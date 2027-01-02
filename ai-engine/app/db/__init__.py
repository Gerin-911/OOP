"""Database engine, session factory, ORM models, and multi-tenant schema switching."""

from app.db.base import Base
from app.db.models import (
    EMBEDDING_DIMENSION,
    CodeEntityRecord,
    DocCodeLinkRecord,
    DocEmbeddingRecord,
)
from app.db.session import (
    DatabaseManager,
    build_search_path_sql,
    create_db_engine,
    create_session_factory,
    get_db_session,
    set_tenant_search_path,
    tenant_session,
)
from app.db.tenant import (
    TENANT_SCHEMA_PATTERN,
    get_current_tenant_schema,
    reset_current_tenant_schema,
    set_current_tenant_schema,
    tenant_context,
    validate_tenant_schema,
)

__all__ = [
    "Base",
    "CodeEntityRecord",
    "DatabaseManager",
    "DocCodeLinkRecord",
    "DocEmbeddingRecord",
    "EMBEDDING_DIMENSION",
    "TENANT_SCHEMA_PATTERN",
    "build_search_path_sql",
    "create_db_engine",
    "create_session_factory",
    "get_current_tenant_schema",
    "get_db_session",
    "reset_current_tenant_schema",
    "set_current_tenant_schema",
    "set_tenant_search_path",
    "tenant_context",
    "tenant_session",
    "validate_tenant_schema",
]
