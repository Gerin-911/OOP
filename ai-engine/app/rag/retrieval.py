from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Any, Literal
from uuid import UUID

from app.core.config import Settings, get_settings
from app.db.models import CodeEntityRecord
from app.db.session import DatabaseManager, tenant_session
from app.rag.embedder import EmbeddingProvider, get_embedding_provider
from app.rag.repository import (
    fetch_code_entity,
    fetch_direct_doc_links,
    search_similar_chunks,
)

MatchSource = Literal["hybrid", "link", "vector"]


@dataclass(frozen=True)
class ImpactedChunk:
    """Ranked document chunk potentially impacted by a changed code entity."""

    chunk_id: UUID
    document_id: UUID
    chunk_index: int
    chunk_text: str
    source_modality: str
    vector_score: float
    link_strength: float
    hybrid_score: float
    match_source: MatchSource


def build_entity_query_text(entity: CodeEntityRecord) -> str:
    """Construct a semantic search query describing a changed code entity."""
    return (
        f"{entity.language} {entity.entity_type} {entity.entity_name} "
        f"in {entity.file_path}"
    )


def merge_and_rank_chunks(
    *,
    vector_candidates: list[dict[str, Any]],
    linked_candidates: list[dict[str, Any]],
    direct_links: dict[UUID, float],
    vector_weight: float,
    link_weight: float,
    top_k: int,
) -> list[ImpactedChunk]:
    """Combine pgvector cosine scores with `doc_code_links` weights and return top-K chunks."""
    total_weight = vector_weight + link_weight
    norm_vec_w = vector_weight / total_weight if total_weight > 0 else 0.5
    norm_link_w = link_weight / total_weight if total_weight > 0 else 0.5

    merged: dict[UUID, dict[str, Any]] = {}
    for candidate in vector_candidates:
        cid = candidate["chunk_id"]
        merged[cid] = {
            **candidate,
            "from_vector": True,
            "from_link": candidate["document_id"] in direct_links,
        }

    for candidate in linked_candidates:
        cid = candidate["chunk_id"]
        if cid in merged:
            merged[cid]["from_link"] = True
            merged[cid]["vector_score"] = max(
                merged[cid]["vector_score"],
                candidate["vector_score"],
            )
        else:
            merged[cid] = {
                **candidate,
                "from_vector": False,
                "from_link": True,
            }

    ranked: list[ImpactedChunk] = []
    for item in merged.values():
        doc_id: UUID = item["document_id"]
        link_strength = max(0.0, min(1.0, float(direct_links.get(doc_id, 0.0))))
        vector_score = max(0.0, min(1.0, float(item["vector_score"])))
        hybrid_score = round(norm_vec_w * vector_score + norm_link_w * link_strength, 6)

        if link_strength > 0.0 and vector_score > 0.0:
            source: MatchSource = "hybrid"
        elif link_strength > 0.0:
            source = "link"
        else:
            source = "vector"

        ranked.append(
            ImpactedChunk(
                chunk_id=item["chunk_id"],
                document_id=doc_id,
                chunk_index=item["chunk_index"],
                chunk_text=item["chunk_text"],
                source_modality=item["source_modality"],
                vector_score=round(vector_score, 6),
                link_strength=round(link_strength, 6),
                hybrid_score=hybrid_score,
                match_source=source,
            )
        )

    ranked.sort(
        key=lambda c: (c.hybrid_score, c.link_strength, c.vector_score),
        reverse=True,
    )
    return ranked[:top_k]


class HybridRetrievalService:
    """Retrieves top-K impacted documentation chunks using pgvector + doc_code_links."""

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        embedding_provider: EmbeddingProvider | None = None,
        db_manager: DatabaseManager | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._embedding_provider = embedding_provider
        self._db_manager = db_manager

    @property
    def embedding_provider(self) -> EmbeddingProvider:
        if self._embedding_provider is None:
            self._embedding_provider = get_embedding_provider(self.settings)
        return self._embedding_provider

    async def find_impacted_chunks(
        self,
        *,
        tenant_schema: str,
        code_entity_id: UUID,
        top_k: int | None = None,
        query_text: str | None = None,
        vector_weight: float | None = None,
        link_weight: float | None = None,
    ) -> tuple[CodeEntityRecord, str, list[ImpactedChunk]]:
        """Lookup a changed code_entity and return its top-K impacted document chunks."""
        k = top_k or self.settings.rag_default_top_k
        vec_w = self.settings.rag_vector_weight if vector_weight is None else vector_weight
        lnk_w = self.settings.rag_link_weight if link_weight is None else link_weight
        candidate_limit = max(k * 4, 20)

        async with tenant_session(tenant_schema, db_manager=self._db_manager) as session:
            entity = await fetch_code_entity(session, code_entity_id)
            if entity is None:
                raise LookupError(
                    f"code_entity {code_entity_id} not found in schema {tenant_schema!r}"
                )

            resolved_query = (query_text or "").strip() or build_entity_query_text(entity)
            query_embedding = await asyncio.to_thread(
                self.embedding_provider.embed_query,
                resolved_query,
            )

            direct_links = await fetch_direct_doc_links(session, code_entity_id)
            vector_candidates = await search_similar_chunks(
                session,
                query_embedding,
                limit=candidate_limit,
            )

            linked_candidates: list[dict[str, Any]] = []
            if direct_links:
                # Always score chunks from directly linked docs even if outside global top window
                linked_candidates = await search_similar_chunks(
                    session,
                    query_embedding,
                    limit=candidate_limit,
                    document_ids=list(direct_links.keys()),
                )

        ranked = merge_and_rank_chunks(
            vector_candidates=vector_candidates,
            linked_candidates=linked_candidates,
            direct_links=direct_links,
            vector_weight=vec_w,
            link_weight=lnk_w,
            top_k=k,
        )
        return entity, resolved_query, ranked
