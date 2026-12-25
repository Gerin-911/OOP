import json
from unittest.mock import AsyncMock

import pytest

from app.core.config import Settings
from app.schemas.events import AIAnalysisResult
from app.workers.kafka_consumer import KafkaConsumerWorker


class DummyProducer:
    output_topic = "ai.analysis.results"

    def __init__(self) -> None:
        self.published: list[AIAnalysisResult] = []
        self.is_started = True

    async def start(self) -> None:
        self.is_started = True

    async def stop(self) -> None:
        self.is_started = False

    async def publish_result(self, result: AIAnalysisResult) -> None:
        self.published.append(result)


@pytest.mark.asyncio
async def test_drift_request_extracts_tenant_schema_and_pr_number() -> None:
    cfg = Settings(kafka_enable_worker=False)
    producer = DummyProducer()
    worker = KafkaConsumerWorker(cfg, producer=producer)  # type: ignore[arg-type]
    consumer = AsyncMock()

    raw = json.dumps(
        {
            "job_id": "job-drift-1",
            "tenant_schema": "tenant_alpha",
            "pr_number": 42,
            "repository": "livingdocs-demo/core-api",
        }
    ).encode("utf-8")

    handled = await worker.handle_raw_message(
        topic="ai.drift.requests",
        raw_value=raw,
        partition=0,
        offset=7,
        consumer=consumer,
    )

    assert handled is True
    assert len(producer.published) == 1
    result = producer.published[0]
    assert result.task_type == "drift"
    assert result.source_topic == "ai.drift.requests"
    assert result.tenant_schema == "tenant_alpha"
    assert result.pr_number == 42
    assert result.job_id == "job-drift-1"
    consumer.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_docgen_and_indexing_topics_are_processed_and_emitted() -> None:
    cfg = Settings(kafka_enable_worker=False)
    producer = DummyProducer()
    worker = KafkaConsumerWorker(cfg, producer=producer)  # type: ignore[arg-type]

    await worker.handle_raw_message(
        topic="ai.docgen.requests",
        raw_value=json.dumps(
            {
                "jobId": "job-doc-1",
                "tenantSchema": "tenant_beta",
                "templateId": "tpl-api",
            }
        ).encode("utf-8"),
    )
    await worker.handle_raw_message(
        topic="ai.indexing.requests",
        raw_value=json.dumps(
            {
                "job_id": "job-idx-1",
                "tenant_schema": "tenant_gamma",
                "changed_files": ["src/main.py", "README.md"],
            }
        ).encode("utf-8"),
    )

    assert [r.task_type for r in producer.published] == ["docgen", "indexing"]
    assert producer.published[0].tenant_schema == "tenant_beta"
    assert producer.published[1].tenant_schema == "tenant_gamma"
    assert producer.published[1].result["changed_files_count"] == 2


@pytest.mark.asyncio
async def test_malformed_and_invalid_messages_are_dropped_and_committed() -> None:
    cfg = Settings(kafka_enable_worker=False)
    producer = DummyProducer()
    worker = KafkaConsumerWorker(cfg, producer=producer)  # type: ignore[arg-type]
    consumer = AsyncMock()

    bad_json = await worker.handle_raw_message(
        topic="ai.drift.requests",
        raw_value=b"{not-json",
        consumer=consumer,
    )
    missing_pr = await worker.handle_raw_message(
        topic="ai.drift.requests",
        raw_value=json.dumps({"tenant_schema": "tenant_alpha"}).encode("utf-8"),
        consumer=consumer,
    )

    assert bad_json is False
    assert missing_pr is False
    assert producer.published == []
    assert consumer.commit.await_count == 2
