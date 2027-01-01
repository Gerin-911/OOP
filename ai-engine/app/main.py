from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from redis.asyncio import Redis

from app.api.routes.ast import router as ast_router
from app.api.routes.health import router as health_router
from app.api.routes.rag import router as rag_router
from app.core.config import Settings, get_settings
from app.core.logging import configure_logging
from app.db.session import DatabaseManager, set_db_manager
from app.workers.kafka_consumer import KafkaConsumerWorker

logger = logging.getLogger(__name__)


def create_app(
    settings: Settings | None = None,
    *,
    db_manager: DatabaseManager | None = None,
    kafka_worker: KafkaConsumerWorker | None = None,
    redis_client: Redis | None = None,
) -> FastAPI:
    """Application factory wiring FastAPI, multi-tenant DB, Redis, and Kafka worker."""
    cfg = settings or get_settings()
    configure_logging(cfg.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        logger.info("Starting %s v%s (%s)", cfg.app_name, cfg.app_version, cfg.app_env)

        active_db = db_manager or DatabaseManager(cfg)
        set_db_manager(active_db)
        app.state.db_manager = active_db

        active_redis = redis_client or Redis.from_url(
            cfg.redis_url,
            encoding="utf-8",
            decode_responses=True,
            socket_connect_timeout=cfg.healthcheck_timeout_seconds,
            socket_timeout=cfg.healthcheck_timeout_seconds,
        )
        owns_redis = redis_client is None
        app.state.redis = active_redis

        active_worker = kafka_worker or KafkaConsumerWorker(cfg)
        app.state.kafka_worker = active_worker
        await active_worker.start()

        try:
            yield
        finally:
            logger.info("Shutting down %s", cfg.app_name)
            await active_worker.stop()
            if owns_redis:
                await active_redis.aclose()
            await active_db.dispose()
            set_db_manager(None)

    app = FastAPI(
        title="LivingDocs AI Engine",
        version=cfg.app_version,
        description=(
            "Internal FastAPI service and parallel aiokafka worker connected to "
            "multi-tenant PostgreSQL (pgvector) for AST, RAG, DocGen, and Drift analysis."
        ),
        lifespan=lifespan,
    )
    app.state.settings = cfg
    app.include_router(health_router)
    app.include_router(ast_router)
    app.include_router(rag_router)
    return app


app = create_app()
