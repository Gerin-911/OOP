from __future__ import annotations

import asyncio
import contextlib
import json
import logging
from datetime import UTC, datetime
from typing import Any

from aiokafka import AIOKafkaConsumer
from aiokafka.errors import KafkaError
from pydantic import ValidationError

from app.core.config import Settings, get_settings
from app.services.processors import AIEventProcessor
from app.workers.kafka_producer import KafkaResultProducer

logger = logging.getLogger(__name__)


def deserialize_json(raw: bytes | None) -> dict[str, Any]:
    """Decode UTF-8 JSON bytes received from Kafka into a dictionary."""
    if not raw:
        raise ValueError("Kafka message value is empty")
    decoded = json.loads(raw.decode("utf-8"))
    if not isinstance(decoded, dict):
        raise ValueError("Kafka message payload must be a JSON object")
    return decoded


class KafkaConsumerWorker:
    """Background aiokafka worker consuming 3 request topics and emitting results.

    Runs concurrently alongside FastAPI inside the same asyncio event loop so the
    container stays within a single Python process and respects the <= 1.5GB RAM budget.
    """

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        processor: AIEventProcessor | None = None,
        producer: KafkaResultProducer | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.processor = processor or AIEventProcessor(self.settings)
        self.producer = producer or KafkaResultProducer(self.settings)

        self._consumer: AIOKafkaConsumer | None = None
        self._task: asyncio.Task[None] | None = None
        self._stop_event = asyncio.Event()

        self._connected = False
        self._last_error: str | None = None
        self._processed_count = 0
        self._failed_count = 0
        self._last_event_at: str | None = None

    @property
    def topics(self) -> tuple[str, str, str]:
        return self.settings.request_topics

    @property
    def is_running(self) -> bool:
        return self._task is not None and not self._task.done()

    @property
    def is_connected(self) -> bool:
        return self._connected and self.producer.is_started

    async def start(self) -> None:
        """Start the background Kafka worker task without blocking FastAPI startup."""
        if not self.settings.kafka_enable_worker:
            logger.info("Kafka worker disabled by KAFKA_ENABLE_WORKER=false")
            return
        if self.is_running:
            return

        self._stop_event.clear()
        self._task = asyncio.create_task(self._run_loop(), name="ai-engine-kafka-worker")
        logger.info(
            "Scheduled Kafka worker for topics=%s output_topic=%s group=%s",
            self.topics,
            self.producer.output_topic,
            self.settings.kafka_consumer_group,
        )

    async def stop(self) -> None:
        """Cancel and wait for the background worker and close Kafka connections."""
        self._stop_event.set()
        task = self._task
        self._task = None
        if task is not None:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task

        await self._cleanup_clients()
        logger.info("Kafka worker stopped")

    async def _cleanup_clients(self) -> None:
        self._connected = False
        consumer = self._consumer
        self._consumer = None
        if consumer is not None:
            try:
                await consumer.stop()
            except Exception as exc:
                logger.warning("Error while stopping Kafka consumer: %s", exc)
        await self.producer.stop()

    async def _connect_clients(self) -> AIOKafkaConsumer:
        """Connect producer and consumer subscribed to the 3 request topics."""
        await self.producer.start()

        consumer = AIOKafkaConsumer(
            *self.topics,
            bootstrap_servers=self.settings.kafka_bootstrap_servers,
            group_id=self.settings.kafka_consumer_group,
            client_id=f"{self.settings.kafka_client_id}-consumer",
            auto_offset_reset=self.settings.kafka_auto_offset_reset,
            enable_auto_commit=False,
        )
        try:
            await consumer.start()
        except Exception:
            await consumer.stop()
            await self.producer.stop()
            raise

        self._consumer = consumer
        self._connected = True
        self._last_error = None
        logger.info(
            "Kafka consumer connected: bootstrap_servers=%s subscribed=%s",
            self.settings.kafka_bootstrap_servers,
            list(self.topics),
        )
        return consumer

    async def _run_loop(self) -> None:
        """Resilient loop that reconnects to Kafka with exponential backoff."""
        backoff = self.settings.kafka_retry_initial_seconds
        max_backoff = self.settings.kafka_retry_max_seconds

        while not self._stop_event.is_set():
            try:
                consumer = await self._connect_clients()
                backoff = self.settings.kafka_retry_initial_seconds

                async for message in consumer:
                    if self._stop_event.is_set():
                        break
                    await self.handle_raw_message(
                        topic=message.topic,
                        raw_value=message.value,
                        partition=message.partition,
                        offset=message.offset,
                        consumer=consumer,
                    )
            except asyncio.CancelledError:
                raise
            except (KafkaError, OSError, RuntimeError) as exc:
                self._connected = False
                self._last_error = str(exc)
                logger.warning(
                    "Kafka connection interrupted (%s); retrying in %.1fs",
                    exc,
                    backoff,
                )
            except Exception as exc:
                self._connected = False
                self._last_error = str(exc)
                logger.exception(
                    "Unexpected Kafka worker error; retrying in %.1fs",
                    backoff,
                )
            finally:
                await self._cleanup_clients()

            if self._stop_event.is_set():
                break

            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(self._stop_event.wait(), timeout=backoff)
            backoff = min(backoff * 2, max_backoff)

    async def handle_raw_message(
        self,
        *,
        topic: str,
        raw_value: bytes | None,
        partition: int | None = None,
        offset: int | None = None,
        consumer: AIOKafkaConsumer | None = None,
    ) -> bool:
        """Decode, validate, process, publish result, and commit a single Kafka record.

        Returns True if a result was processed and published, False if skipped/poisoned.
        """
        try:
            payload = deserialize_json(raw_value)
        except (UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
            self._failed_count += 1
            self._last_error = f"Malformed payload on {topic}: {exc}"
            logger.error(
                "Dropping malformed Kafka message: topic=%s partition=%s offset=%s error=%s",
                topic,
                partition,
                offset,
                exc,
            )
            if consumer is not None:
                await consumer.commit()
            return False

        try:
            result = await self.processor.process_message(topic, payload)
        except (ValidationError, ValueError) as exc:
            self._failed_count += 1
            self._last_error = f"Validation error on {topic}: {exc}"
            logger.error(
                "Dropping invalid Kafka event: topic=%s partition=%s offset=%s error=%s",
                topic,
                partition,
                offset,
                exc,
            )
            if consumer is not None:
                await consumer.commit()
            return False

        # Publish BEFORE committing offset so transient Kafka send failures trigger redelivery.
        await self.producer.publish_result(result)
        self._processed_count += 1
        self._last_event_at = datetime.now(UTC).isoformat()

        if consumer is not None:
            await consumer.commit()
        return True

    def health_status(self) -> dict[str, Any]:
        """Return diagnostic health snapshot for `/health`."""
        if not self.settings.kafka_enable_worker:
            status = "disabled"
        elif self.is_connected:
            status = "up"
        else:
            status = "down"

        details: dict[str, Any] = {
            "bootstrap_servers": self.settings.kafka_bootstrap_servers,
            "consumer_group": self.settings.kafka_consumer_group,
            "subscribed_topics": list(self.topics),
            "output_topic": self.producer.output_topic,
            "worker_running": self.is_running,
            "producer_connected": self.producer.is_started,
            "processed_count": self._processed_count,
            "failed_count": self._failed_count,
            "last_event_at": self._last_event_at,
        }
        if self._last_error:
            details["last_error"] = self._last_error

        return {"status": status, "details": details}
