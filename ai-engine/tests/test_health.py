import httpx
import pytest

from app.core.config import Settings
from app.main import create_app


class FakeDBManager:
    def __init__(self, status: str = "up", pgvector: bool = True) -> None:
        self._status = status
        self._pgvector = pgvector

    async def check_health(self, timeout_seconds: float | None = None) -> dict:
        return {"status": self._status, "pgvector": self._pgvector}

    async def dispose(self) -> None:
        return None


class FakeRedis:
    def __init__(self, healthy: bool = True) -> None:
        self._healthy = healthy

    async def ping(self) -> bool:
        if not self._healthy:
            raise ConnectionError("redis unavailable")
        return True

    async def aclose(self) -> None:
        return None


class FakeKafkaWorker:
    def __init__(self, status: str = "up") -> None:
        self._status = status

    async def start(self) -> None:
        return None

    async def stop(self) -> None:
        return None

    def health_status(self) -> dict:
        return {
            "status": self._status,
            "details": {
                "subscribed_topics": [
                    "ai.drift.requests",
                    "ai.docgen.requests",
                    "ai.indexing.requests",
                ],
                "output_topic": "ai.analysis.results",
            },
        }


@pytest.mark.asyncio
async def test_health_returns_200_ok_when_all_components_healthy() -> None:
    app = create_app(
        settings=Settings(kafka_enable_worker=False),
        db_manager=FakeDBManager("up", True),  # type: ignore[arg-type]
        kafka_worker=FakeKafkaWorker("up"),  # type: ignore[arg-type]
        redis_client=FakeRedis(True),  # type: ignore[arg-type]
    )
    transport = httpx.ASGITransport(app=app)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=transport, base_url="http://test") as client,
    ):
        resp = await client.get("/health")
        ready = await client.get("/health/ready")

    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
    assert resp.json()["components"]["database"]["details"]["pgvector"] is True
    assert ready.status_code == 200


@pytest.mark.asyncio
async def test_health_returns_200_degraded_and_ready_returns_503() -> None:
    app = create_app(
        settings=Settings(kafka_enable_worker=False),
        db_manager=FakeDBManager("down", False),  # type: ignore[arg-type]
        kafka_worker=FakeKafkaWorker("down"),  # type: ignore[arg-type]
        redis_client=FakeRedis(False),  # type: ignore[arg-type]
    )
    transport = httpx.ASGITransport(app=app)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=transport, base_url="http://test") as client,
    ):
        resp = await client.get("/health")
        ready = await client.get("/health/ready")

    assert resp.status_code == 200
    assert resp.json()["status"] == "degraded"
    assert ready.status_code == 503
