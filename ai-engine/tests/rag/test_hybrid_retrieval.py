from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import httpx
import pytest

from app.core.config import Settings
from app.main import create_app
from app.rag.retrieval import ImpactedChunk, merge_and_rank_chunks


def test_merge_and_rank_chunks_combines_vector_and_direct_links() -> None:
    doc_hybrid = uuid4()
    doc_vector_only = uuid4()
    doc_link_only = uuid4()

    c_hybrid = uuid4()
    c_vec = uuid4()
    c_link = uuid4()

    ranked = merge_and_rank_chunks(
        vector_candidates=[
            {
                "chunk_id": c_vec,
                "document_id": doc_vector_only,
                "chunk_index": 0,
                "chunk_text": "High semantic similarity only",
                "source_modality": "TEXT",
                "vector_score": 0.90,
            },
            {
                "chunk_id": c_hybrid,
                "document_id": doc_hybrid,
                "chunk_index": 1,
                "chunk_text": "Both linked and semantically similar",
                "source_modality": "TEXT",
                "vector_score": 0.80,
            },
        ],
        linked_candidates=[
            {
                "chunk_id": c_link,
                "document_id": doc_link_only,
                "chunk_index": 0,
                "chunk_text": "Directly linked doc with low wording overlap",
                "source_modality": "TEXT",
                "vector_score": 0.0,
            },
        ],
        direct_links={
            doc_hybrid: 1.0,
            doc_link_only: 0.95,
        },
        vector_weight=0.55,
        link_weight=0.45,
        top_k=2,
    )

    assert len(ranked) == 2
    assert ranked[0].chunk_id == c_hybrid
    assert ranked[0].match_source == "hybrid"
    assert ranked[0].hybrid_score == pytest.approx(0.55 * 0.80 + 0.45 * 1.0, abs=1e-5)

    assert ranked[1].chunk_id == c_vec
    assert ranked[1].match_source == "vector"
    assert ranked[1].hybrid_score == pytest.approx(0.55 * 0.90, abs=1e-5)


@pytest.mark.asyncio
async def test_post_internal_rag_impacted_docs_returns_ranked_items() -> None:
    app = create_app(settings=Settings(kafka_enable_worker=False))
    entity_id = uuid4()
    doc_id = uuid4()
    chunk_id = uuid4()

    fake_entity = MagicMock(
        id=entity_id,
        entity_type="endpoint",
        entity_name="UserController.getUser",
        file_path="UserController.java",
    )
    fake_retrieval = MagicMock()
    fake_retrieval.find_impacted_chunks = AsyncMock(
        return_value=(
            fake_entity,
            "java endpoint UserController.getUser in UserController.java",
            [
                ImpactedChunk(
                    chunk_id=chunk_id,
                    document_id=doc_id,
                    chunk_index=0,
                    chunk_text="## Users API\nGET /users/{id}",
                    source_modality="TEXT",
                    vector_score=0.88,
                    link_strength=1.0,
                    hybrid_score=0.934,
                    match_source="hybrid",
                )
            ],
        )
    )
    app.state.retrieval_service = fake_retrieval

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/internal/rag/impacted-docs",
            json={
                "tenant_schema": "tenant_acme",
                "code_entity_id": str(entity_id),
                "top_k": 5,
            },
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["tenant_schema"] == "tenant_acme"
    assert body["entity_name"] == "UserController.getUser"
    assert len(body["items"]) == 1
    assert body["items"][0]["match_source"] == "hybrid"
    assert body["items"][0]["hybrid_score"] == 0.934


@pytest.mark.asyncio
async def test_post_internal_rag_impacted_docs_returns_404_and_422() -> None:
    app = create_app(settings=Settings(kafka_enable_worker=False))
    fake_retrieval = MagicMock()
    fake_retrieval.find_impacted_chunks = AsyncMock(side_effect=LookupError("not found"))
    app.state.retrieval_service = fake_retrieval

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        not_found = await client.post(
            "/internal/rag/impacted-docs",
            json={"tenant_schema": "tenant_acme", "code_entity_id": str(uuid4())},
        )

    fake_retrieval.find_impacted_chunks = AsyncMock(side_effect=ValueError("bad schema"))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        invalid = await client.post(
            "/internal/rag/impacted-docs",
            json={"tenant_schema": "bad;drop", "code_entity_id": str(uuid4())},
        )

    assert not_found.status_code == 404
    assert invalid.status_code == 422
