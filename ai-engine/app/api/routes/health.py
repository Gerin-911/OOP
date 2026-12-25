from __future__ import annotations

import asyncio
import logging
from pathlib import Path
from typing import Any

try:
    import resource
except ImportError:  # Windows local development
    resource = None  # type: ignore[assignment]

from fastapi import APIRouter, Request, status
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.schemas.health import ComponentHealth, HealthResponse

logger = logging.getLogger(__name__)
router = APIRouter(tags=["health"])


def get_process_rss_mb() -> float | None:
    """Read current process resident memory (RSS) in MiB without external dependencies."""
    proc_status = Path("/proc/self/status")
    if proc_status.is_file():
        try:
            for line in proc_status.read_text(encoding="utf-8").splitlines():
                if line.startswith("VmRSS:"):
                    kb = int(line.split()[1])
                    return round(kb / 1024.0, 2)
        except Exception:
            pass

    if resource is not None:
        try:
            rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            return round(rss / 1024.0, 2)
        except Exception:
            return None
    return None


async def _check_redis(request: Request, timeout_seconds: float) -> ComponentHealth:
    redis_client: Any = getattr(request.app.state, "redis", None)
    if redis_client is None:
        return ComponentHealth(status="down", details={"error": "Redis client not initialized"})

    try:
        async with asyncio.timeout(timeout_seconds):
            pong = await redis_client.ping()
        return ComponentHealth(
            status="up" if pong else "down",
            details={"ping": bool(pong)},
        )
    except Exception as exc:
        logger.warning("Redis health check failed: %s", exc)
        return ComponentHealth(status="down", details={"error": str(exc)})


async def _build_health_response(request: Request) -> HealthResponse:
    settings = getattr(request.app.state, "settings", None) or get_settings()
    db_manager = request.app.state.db_manager
    kafka_worker = request.app.state.kafka_worker

    db_raw, redis_health = await asyncio.gather(
        db_manager.check_health(settings.healthcheck_timeout_seconds),
        _check_redis(request, settings.healthcheck_timeout_seconds),
    )

    db_details = dict(db_raw)
    db_status = db_details.pop("status", "down")
    db_component = ComponentHealth(status=db_status, details=db_details)

    kafka_raw = kafka_worker.health_status()
    kafka_component = ComponentHealth(
        status=kafka_raw["status"],
        details=kafka_raw["details"],
    )

    components = {
        "database": db_component,
        "redis": redis_health,
        "kafka": kafka_component,
    }

    kafka_ok = kafka_component.status in {"up", "disabled"}
    db_ok = db_component.status == "up" and bool(db_component.details.get("pgvector", False))
    redis_ok = redis_health.status == "up"
    overall = "ok" if (db_ok and redis_ok and kafka_ok) else "degraded"

    return HealthResponse(
        status=overall,
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        memory_rss_mb=get_process_rss_mb(),
        components=components,
    )


@router.get(
    "/health",
    response_model=HealthResponse,
    status_code=status.HTTP_200_OK,
    summary="Service health check",
)
async def health(request: Request) -> HealthResponse:
    """Return HTTP 200 OK with service status and dependency diagnostics."""
    return await _build_health_response(request)


@router.get(
    "/health/ready",
    response_model=HealthResponse,
    summary="Strict readiness probe",
)
async def readiness(request: Request) -> JSONResponse:
    """Return 200 when all dependencies are ready, or 503 when degraded."""
    report = await _build_health_response(request)
    http_status = (
        status.HTTP_200_OK
        if report.status == "ok"
        else status.HTTP_503_SERVICE_UNAVAILABLE
    )
    return JSONResponse(status_code=http_status, content=report.model_dump(mode="json"))
