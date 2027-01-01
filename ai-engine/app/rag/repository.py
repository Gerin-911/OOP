from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import CodeEntityRecord, DocCodeLinkRecord, DocEmbeddingRecord
from app.rag.chunker import DocumentChunk
from app.schemas.ast import ASTEntity


@dataclass(frozen=True)
class UpsertEntitiesResult:
    """Summary of persisting AST entities for a single source file."""

    saved_count: int
    inserted_count: int
    updated_count: int
    deleted_count: int
    changed_entity_ids: list[UUID]
    entity_ids: list[UUID]


async def upsert_code_entities(
    session: AsyncSession,
    *,
    file_path: str,
    language: str,
    entities: Sequence[ASTEntity],
    repository_id: UUID | None = None,
    commit_sha: str | None = None,
) -> UpsertEntitiesResult:
    """Upsert parsed AST entities into `code_entities` while preserving existing IDs.

    Preserving UUIDs for matching `(entity_type, entity_name)` keeps foreign keys in
    `doc_code_links` intact whenever a method or endpoint changes.
    """
    stmt = select(CodeEntityRecord).where(CodeEntityRecord.file_path == file_path)
    if repository_id is not None:
        stmt = stmt.where(CodeEntityRecord.repository_id == repository_id)
    else:
        stmt = stmt.where(CodeEntityRecord.repository_id.is_(None))

    existing_rows = list((await session.execute(stmt)).scalars().all())
    existing_by_key: dict[tuple[str, str], CodeEntityRecord] = {
        (row.entity_type, row.entity_name): row for row in existing_rows
    }

    seen_keys: set[tuple[str, str]] = set()
    inserted_count = 0
    updated_count = 0
    changed_ids: list[UUID] = []
    entity_ids: list[UUID] = []

    for entity in entities:
        entity_name = entity.qualified_name[:255]
        key = (entity.kind, entity_name)
        if key in seen_keys:
            # Handle Java overloads sharing the same qualified_name gracefully
            continue
        seen_keys.add(key)

        existing = existing_by_key.get(key)
        if existing is None:
            record = CodeEntityRecord(
                repository_id=repository_id,
                file_path=file_path,
                entity_type=entity.kind,
                entity_name=entity_name,
                signature_hash=entity.signature_hash,
                body_hash=entity.body_hash,
                language=language,
                start_line=entity.start_line,
                end_line=entity.end_line,
                last_commit_sha=commit_sha,
            )
            session.add(record)
            await session.flush()
            inserted_count += 1
            changed_ids.append(record.id)
            entity_ids.append(record.id)
        else:
            changed = (
                existing.signature_hash != entity.signature_hash
                or existing.body_hash != entity.body_hash
            )
            existing.signature_hash = entity.signature_hash
            existing.body_hash = entity.body_hash
            existing.language = language
            existing.start_line = entity.start_line
            existing.end_line = entity.end_line
            existing.last_commit_sha = commit_sha
            existing.updated_at = func.now()
            if changed:
                updated_count += 1
                changed_ids.append(existing.id)
            entity_ids.append(existing.id)

    deleted_count = 0
    for key, row in existing_by_key.items():
        if key not in seen_keys:
            await session.delete(row)
            deleted_count += 1

    await session.flush()
    return UpsertEntitiesResult(
        saved_count=len(entity_ids),
        inserted_count=inserted_count,
        updated_count=updated_count,
        deleted_count=deleted_count,
        changed_entity_ids=changed_ids,
        entity_ids=entity_ids,
    )


async def replace_document_embeddings(
    session: AsyncSession,
    *,
    document_id: UUID,
    chunks: Sequence[DocumentChunk],
    embeddings: Sequence[list[float]],
) -> int:
    """Atomically replace all `doc_embeddings` rows for a document inside the transaction."""
    if len(chunks) != len(embeddings):
        raise ValueError(
            f"Chunk count ({len(chunks)}) does not match embedding count ({len(embeddings)})."
        )

    await session.execute(
        delete(DocEmbeddingRecord).where(DocEmbeddingRecord.document_id == document_id)
    )

    records = [
        DocEmbeddingRecord(
            document_id=document_id,
            chunk_index=chunk.chunk_index,
            chunk_text=chunk.chunk_text,
            source_modality=chunk.source_modality,
            embedding=embedding,
        )
        for chunk, embedding in zip(chunks, embeddings, strict=True)
    ]
    if records:
        session.add_all(records)
        await session.flush()
    return len(records)


async def fetch_code_entity(
    session: AsyncSession,
    code_entity_id: UUID,
) -> CodeEntityRecord | None:
    """Fetch a single `code_entities` row by UUID inside the active tenant transaction."""
    stmt = select(CodeEntityRecord).where(CodeEntityRecord.id == code_entity_id)
    return (await session.execute(stmt)).scalar_one_or_none()


async def fetch_direct_doc_links(
    session: AsyncSession,
    code_entity_id: UUID,
) -> dict[UUID, float]:
    """Return `{document_id: link_strength}` from `doc_code_links` for a code entity."""
    stmt = select(DocCodeLinkRecord.document_id, DocCodeLinkRecord.link_strength).where(
        DocCodeLinkRecord.code_entity_id == code_entity_id
    )
    rows = (await session.execute(stmt)).all()
    return {row.document_id: float(row.link_strength) for row in rows}


async def search_similar_chunks(
    session: AsyncSession,
    query_embedding: list[float],
    *,
    limit: int = 20,
    document_ids: Sequence[UUID] | None = None,
) -> list[dict[str, Any]]:
    """Run pgvector cosine similarity search against `doc_embeddings` (uses HNSW index)."""
    distance = DocEmbeddingRecord.embedding.cosine_distance(query_embedding).label("distance")
    stmt = select(DocEmbeddingRecord, distance)
    if document_ids is not None:
        if not document_ids:
            return []
        stmt = stmt.where(DocEmbeddingRecord.document_id.in_(list(document_ids)))

    stmt = stmt.order_by(distance.asc()).limit(limit)
    rows = (await session.execute(stmt)).all()

    results: list[dict[str, Any]] = []
    for record, dist in rows:
        raw_dist = float(dist) if dist is not None else 1.0
        # pgvector cosine distance = 1 - cosine_similarity, clamped to [0, 1]
        similarity = max(0.0, min(1.0, 1.0 - raw_dist))
        results.append(
            {
                "chunk_id": record.id,
                "document_id": record.document_id,
                "chunk_index": record.chunk_index,
                "chunk_text": record.chunk_text,
                "source_modality": record.source_modality,
                "vector_score": similarity,
            }
        )
    return results
