from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from sqlalchemy import event, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import Session, SessionTransaction

from app.core.config import Settings, get_settings
from app.db.tenant import (
    get_current_tenant_schema,
    quote_identifier,
    tenant_context,
    validate_tenant_schema,
)

logger = logging.getLogger(__name__)


def build_search_path_sql(tenant_schema: str, *, include_public: bool = True) -> str:
    """Build a transaction-local SET LOCAL search_path statement for a validated tenant."""
    quoted_tenant = quote_identifier(tenant_schema)
    if include_public and tenant_schema != "public":
        return f"SET LOCAL search_path TO {quoted_tenant}, public"
    return f"SET LOCAL search_path TO {quoted_tenant}"


def create_db_engine(settings: Settings | None = None) -> AsyncEngine:
    """Create the async SQLAlchemy engine configured for multi-tenant asyncpg pooling."""
    cfg = settings or get_settings()

    # IMPORTANT: statement_cache_size=0 prevents asyncpg from reusing prepared statements
    # bound to Tenant A's table OIDs when a pooled connection switches search_path to Tenant B.
    engine = create_async_engine(
        cfg.database_url,
        echo=cfg.db_echo,
        pool_size=cfg.db_pool_size,
        max_overflow=cfg.db_max_overflow,
        pool_timeout=cfg.db_pool_timeout,
        pool_recycle=cfg.db_pool_recycle,
        pool_pre_ping=True,
        pool_reset_on_return="rollback",
        connect_args={
            "statement_cache_size": 0,
            "command_timeout": cfg.db_command_timeout,
        },
    )
    return engine


def _register_tenant_search_path_listener(session_class: type[Session]) -> None:
    """Attach an after_begin listener that applies SET LOCAL search_path automatically."""
    if getattr(session_class, "_livingdocs_tenant_listener_attached", False):
        return

    @event.listens_for(session_class, "after_begin")
    def _apply_tenant_search_path(
        session: Session,
        transaction: SessionTransaction,
        connection: Connection,
    ) -> None:
        if connection.dialect.name != "postgresql":
            return

        # Explicit session.info["tenant_schema"] takes precedence over ContextVar.
        schema = session.info.get("tenant_schema") or get_current_tenant_schema()
        if not schema:
            return

        validated = validate_tenant_schema(schema)
        sql = build_search_path_sql(validated, include_public=True)
        connection.exec_driver_sql(sql)

    session_class._livingdocs_tenant_listener_attached = True  # type: ignore[attr-defined]


class TenantAwareSession(Session):
    """Sync session class carrying the automatic multi-tenant search_path hook."""


_register_tenant_search_path_listener(TenantAwareSession)


class TenantAsyncSession(AsyncSession):
    """AsyncSession subclass bound to TenantAwareSession for automatic search_path switching."""

    sync_session_class = TenantAwareSession


def create_session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    """Create an async session maker bound to the multi-tenant session hook."""
    return async_sessionmaker(
        bind=engine,
        class_=TenantAsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )


async def set_tenant_search_path(
    session: AsyncSession,
    tenant_schema: str,
    *,
    include_public: bool = True,
) -> str:
    """Validate and apply SET LOCAL search_path on the current transaction of a session."""
    validated = validate_tenant_schema(tenant_schema)
    session.sync_session.info["tenant_schema"] = validated
    sql = build_search_path_sql(validated, include_public=include_public)
    await session.execute(text(sql))
    return validated


class DatabaseManager:
    """Lifecycle wrapper owning the AsyncEngine and async_sessionmaker."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self._engine: AsyncEngine | None = None
        self._session_factory: async_sessionmaker[AsyncSession] | None = None

    @property
    def engine(self) -> AsyncEngine:
        if self._engine is None:
            self._engine = create_db_engine(self.settings)
        return self._engine

    @property
    def session_factory(self) -> async_sessionmaker[AsyncSession]:
        if self._session_factory is None:
            self._session_factory = create_session_factory(self.engine)
        return self._session_factory

    async def check_health(self, timeout_seconds: float | None = None) -> dict[str, Any]:
        """Verify PostgreSQL connectivity and pgvector extension availability."""
        import asyncio

        timeout = timeout_seconds or self.settings.healthcheck_timeout_seconds
        try:
            async with asyncio.timeout(timeout):
                async with self.engine.connect() as conn:
                    await conn.execute(text("SELECT 1"))
                    ext_result = await conn.execute(
                        text("SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector')")
                    )
                    has_pgvector = bool(ext_result.scalar())
            return {
                "status": "up",
                "pgvector": has_pgvector,
            }
        except Exception as exc:
            logger.warning("Database health check failed: %s", exc)
            return {
                "status": "down",
                "pgvector": False,
                "error": str(exc),
            }

    async def dispose(self) -> None:
        """Close all pooled connections cleanly."""
        if self._engine is not None:
            await self._engine.dispose()
            self._engine = None
            self._session_factory = None


_default_db_manager: DatabaseManager | None = None


def get_db_manager() -> DatabaseManager:
    """Return the process-wide DatabaseManager instance."""
    global _default_db_manager
    if _default_db_manager is None:
        _default_db_manager = DatabaseManager()
    return _default_db_manager


def set_db_manager(manager: DatabaseManager | None) -> None:
    """Override the process-wide DatabaseManager (useful for lifespan/tests)."""
    global _default_db_manager
    _default_db_manager = manager


@asynccontextmanager
async def tenant_session(
    tenant_schema: str,
    *,
    db_manager: DatabaseManager | None = None,
) -> AsyncIterator[AsyncSession]:
    """Open an AsyncSession scoped to tenant_schema with automatic SET LOCAL search_path.

    Usage:
        async with tenant_session("tenant_acme") as session:
            ...
    """
    manager = db_manager or get_db_manager()
    validated = validate_tenant_schema(tenant_schema)
    with tenant_context(validated):
        async with manager.session_factory() as session:
            session.sync_session.info["tenant_schema"] = validated
            async with session.begin():
                yield session


async def get_db_session() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency yielding an AsyncSession.

    If a tenant schema is set via `tenant_context(...)`, the `after_begin` listener
    automatically applies `SET LOCAL search_path TO "<tenant>", public`.
    """
    manager = get_db_manager()
    async with manager.session_factory() as session, session.begin():
        yield session
