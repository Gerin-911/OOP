from __future__ import annotations

import json
import logging
from typing import Any

from aiokafka import AIOKafkaProducer

from app.core.config import Settings, get_settings
from app.schemas.events import AIAnalysisResult

logger = logging.getLogger(__name__)


def serialize_json(value: dict[str, Any]) -> bytes:
    """Serialize a dictionary payload to UTF-8 JSON bytes for Kafka."""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=str).encode("utf-8")


class KafkaResultProducer:
    """Async Kafka producer publishing AI analysis results to `ai.analysis.results`."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self._producer: AIOKafkaProducer | None = None
        self._started = False

    @property
    def is_started(self) -> bool:
        return self._started and self._producer is not None

    @property
    def output_topic(self) -> str:
        return self.settings.kafka_topic_analysis_results

    async def start(self) -> None:
        """Initialize and start the underlying AIOKafkaProducer."""
        if self.is_started:
            return

        producer = AIOKafkaProducer(
            bootstrap_servers=self.settings.kafka_bootstrap_servers,
            client_id=f"{self.settings.kafka_client_id}-producer",
            acks="all",
            value_serializer=serialize_json,
        )
        try:
            await producer.start()
        except Exception:
            await producer.stop()
            raise

        self._producer = producer
        self._started = True
        logger.info(
            "Kafka producer connected: bootstrap_servers=%s output_topic=%s",
            self.settings.kafka_bootstrap_servers,
            self.output_topic,
        )

    async def stop(self) -> None:
        """Flush and stop the underlying AIOKafkaProducer cleanly."""
        producer = self._producer
        self._producer = None
        self._started = False
        if producer is not None:
            try:
                await producer.stop()
                logger.info("Kafka producer stopped")
            except Exception as exc:
                logger.warning("Error while stopping Kafka producer: %s", exc)

    async def publish_result(self, result: AIAnalysisResult) -> None:
        """Send an AIAnalysisResult message to `ai.analysis.results` keyed by tenant_schema."""
        if not self.is_started or self._producer is None:
            raise RuntimeError("Kafka producer is not started")

        payload = result.model_dump(mode="json")
        key = result.tenant_schema.encode("utf-8")

        metadata = await self._producer.send_and_wait(
            topic=self.output_topic,
            value=payload,
            key=key,
        )
        logger.info(
            "Published result: topic=%s partition=%s offset=%s "
            "job_id=%s tenant_schema=%s status=%s",
            metadata.topic,
            metadata.partition,
            metadata.offset,
            result.job_id,
            result.tenant_schema,
            result.status,
        )
