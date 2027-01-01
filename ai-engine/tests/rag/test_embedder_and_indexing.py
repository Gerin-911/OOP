import math
from collections.abc import Sequence
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from app.core.config import Settings
from app.db.models import EMBEDDING_DIMENSION
from app.rag.embedder import EmbeddingProvider, FastEmbedProvider, normalize_vector
from app.rag.indexing_service import IndexingService
from app.services.processors import AIEventProcessor


class FakeEmbedder(EmbeddingProvider):
    @property
    def model_name(self) -> str:
        return "fake/384-dim"

    @property
    def dimension(self) -> int:
        return EMBEDDING_DIMENSION

    def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for idx, _ in enumerate(texts):
            raw = [0.0] * EMBEDDING_DIMENSION
            raw[idx % EMBEDDING_DIMENSION] = 1.0
            vectors.append(raw)
        return vectors


def test_normalize_vector_unit_length_and_zero_vector() -> None:
    normed = normalize_vector([3.0, 4.0])
    assert math.isclose(math.sqrt(sum(v * v for v in normed)), 1.0)
    assert normalize_vector([0.0, 0.0]) == [0.0, 0.0]


def test_fastembed_provider_validates_384_dimension() -> None:
    provider = FastEmbedProvider(model_name="BAAI/bge-small-en-v1.5", expected_dim=384)
    fake_model = MagicMock()
    fake_model.embed.return_value = [[0.1] * 128]
    provider._model = fake_model

    with pytest.raises(ValueError, match="expected 384"):
        provider.embed_texts(["hello"])


@pytest.mark.asyncio
async def test_indexing_service_parses_ts_chunks_docs_and_persists() -> None:
    doc_id = uuid4()
    entity_id = uuid4()
    fake_session = AsyncMock()

    @asynccontextmanager
    async def fake_tenant_session(schema: str, db_manager=None):
        assert schema == "tenant_acme"
        yield fake_session

    mock_upsert = AsyncMock()
    mock_upsert.return_value = MagicMock(
        saved_count=3,
        changed_entity_ids=[entity_id],
    )
    mock_replace = AsyncMock(return_value=2)

    service = IndexingService(
        Settings(kafka_enable_worker=False),
        embedding_provider=FakeEmbedder(),
    )
    with (
        patch("app.rag.indexing_service.tenant_session", fake_tenant_session),
        patch("app.rag.indexing_service.upsert_code_entities", mock_upsert),
        patch("app.rag.indexing_service.replace_document_embeddings", mock_replace),
    ):
        summary = await service.index_batch(
            tenant_schema="tenant_acme",
            commit_sha="abc123",
            files=[
                {
                    "file_path": "src/users.ts",
                    "content": "export interface User { id: string; }\nexport function hi() {}",
                }
            ],
            documents=[
                {
                    "document_id": str(doc_id),
                    "title": "Users API",
                    "content_markdown": "# Overview\nDocs.\n\n## Endpoints\nGET /users",
                }
            ],
        )

    assert summary.files_indexed == 1
    assert summary.entities_indexed == 3
    assert summary.entities_changed == 1
    assert summary.documents_indexed == 1
    assert summary.chunks_indexed == 2
    assert summary.embedding_dim == 384
    assert summary.changed_entity_ids == [str(entity_id)]

    # Verify embeddings passed to DB replacement are 384-dimensional
    call_kwargs = mock_replace.await_args.kwargs
    assert call_kwargs["document_id"] == doc_id
    assert len(call_kwargs["embeddings"]) == 2
    assert all(len(v) == 384 for v in call_kwargs["embeddings"])


@pytest.mark.asyncio
async def test_processor_handles_rich_indexing_event_to_completed() -> None:
    fake_indexing = MagicMock()
    fake_indexing.index_batch = AsyncMock(
        return_value=MagicMock(
            to_dict=lambda: {
                "tenant_schema": "tenant_acme",
                "files_indexed": 1,
                "entities_indexed": 2,
                "entities_changed": 2,
                "documents_indexed": 1,
                "chunks_indexed": 3,
                "embedding_model": "BAAI/bge-small-en-v1.5",
                "embedding_dim": 384,
                "changed_entity_ids": [],
            }
        )
    )
    processor = AIEventProcessor(
        Settings(kafka_enable_worker=False),
        indexing_service=fake_indexing,
    )
    result = await processor.process_message(
        "ai.indexing.requests",
        {
            "job_id": "idx-full-1",
            "tenant_schema": "tenant_acme",
            "repo_id": str(uuid4()),
            "files": [{"file_path": "a.py", "content": "def f(): pass"}],
            "documents": [{"document_id": str(uuid4()), "content_markdown": "# A\nText"}],
        },
    )
    assert result.status == "COMPLETED"
    assert result.result["chunks_indexed"] == 3
    assert result.result["embedding_dim"] == 384
