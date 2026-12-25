from __future__ import annotations

import logging
from typing import Any

from app.core.config import Settings, get_settings
from app.db.tenant import tenant_context
from app.schemas.events import (
    AIAnalysisResult,
    DocGenRequest,
    DriftAnalysisRequest,
    RepoIndexingRequest,
)

logger = logging.getLogger(__name__)


class AIEventProcessor:
    """Dispatches Kafka request events within the caller's tenant schema context.

    Currently provides validated scaffold handlers ready to be extended with
    Tree-sitter AST parsing (TV4), pgvector RAG retrieval (TV4), and FreeLLMRouter
    drift/docgen pipelines (TV5).
    """

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    async def process_message(self, topic: str, payload: dict[str, Any]) -> AIAnalysisResult:
        """Route a decoded Kafka JSON payload to its topic-specific handler."""
        if topic == self.settings.kafka_topic_drift_requests:
            event = DriftAnalysisRequest.model_validate(payload)
            return await self.handle_drift_request(topic, event)

        if topic == self.settings.kafka_topic_docgen_requests:
            event = DocGenRequest.model_validate(payload)
            return await self.handle_docgen_request(topic, event)

        if topic == self.settings.kafka_topic_indexing_requests:
            event = RepoIndexingRequest.model_validate(payload)
            return await self.handle_indexing_request(topic, event)

        raise ValueError(f"Unsupported Kafka request topic: {topic}")

    async def handle_drift_request(
        self,
        topic: str,
        event: DriftAnalysisRequest,
    ) -> AIAnalysisResult:
        """Process a PR drift detection request from `ai.drift.requests`."""
        with tenant_context(event.tenant_schema):
            logger.info(
                "Received drift request: topic=%s job_id=%s tenant_schema=%s pr_number=%s",
                topic,
                event.job_id,
                event.tenant_schema,
                event.pr_number,
            )
            return AIAnalysisResult(
                job_id=event.job_id,
                source_topic=topic,
                task_type="drift",
                tenant_schema=event.tenant_schema,
                pr_number=event.pr_number,
                workspace_id=event.workspace_id,
                repo_id=event.repo_id,
                status="ACCEPTED",
                result={
                    "message": "Drift analysis request received and scoped to tenant schema",
                    "tenant_schema": event.tenant_schema,
                    "pr_number": event.pr_number,
                },
            )

    async def handle_docgen_request(
        self,
        topic: str,
        event: DocGenRequest,
    ) -> AIAnalysisResult:
        """Process a document generation request from `ai.docgen.requests`."""
        with tenant_context(event.tenant_schema):
            logger.info(
                "Received docgen request: topic=%s job_id=%s tenant_schema=%s template_id=%s",
                topic,
                event.job_id,
                event.tenant_schema,
                event.template_id,
            )
            return AIAnalysisResult(
                job_id=event.job_id,
                source_topic=topic,
                task_type="docgen",
                tenant_schema=event.tenant_schema,
                workspace_id=event.workspace_id,
                repo_id=event.repo_id,
                status="ACCEPTED",
                result={
                    "message": "Doc generation request received and scoped to tenant schema",
                    "tenant_schema": event.tenant_schema,
                    "template_id": event.template_id,
                },
            )

    async def handle_indexing_request(
        self,
        topic: str,
        event: RepoIndexingRequest,
    ) -> AIAnalysisResult:
        """Process a repository indexing request from `ai.indexing.requests`."""
        with tenant_context(event.tenant_schema):
            logger.info(
                "Received indexing request: topic=%s job_id=%s tenant_schema=%s files=%d",
                topic,
                event.job_id,
                event.tenant_schema,
                len(event.changed_files),
            )
            return AIAnalysisResult(
                job_id=event.job_id,
                source_topic=topic,
                task_type="indexing",
                tenant_schema=event.tenant_schema,
                workspace_id=event.workspace_id,
                repo_id=event.repo_id,
                status="ACCEPTED",
                result={
                    "message": "Indexing request received and scoped to tenant schema",
                    "tenant_schema": event.tenant_schema,
                    "changed_files_count": len(event.changed_files),
                },
            )
