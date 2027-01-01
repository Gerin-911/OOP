from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from typing import Any
from uuid import UUID

from app.ast.factory import parse_source
from app.core.config import Settings, get_settings
from app.db.session import DatabaseManager, tenant_session
from app.rag.chunker import chunk_markdown
from app.rag.embedder import EmbeddingProvider, get_embedding_provider
from app.rag.repository import replace_document_embeddings, upsert_code_entities

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class IndexingSummary:
    """Aggregated statistics returned after indexing files and documents."""

    tenant_schema: str
    files_indexed: int = 0
    entities_indexed: int = 0
    entities_changed: int = 0
    documents_indexed: int = 0
    chunks_indexed: int = 0
    embedding_model: str = ""
    embedding_dim: int = 384
    changed_entity_ids: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "tenant_schema": self.tenant_schema,
            "files_indexed": self.files_indexed,
            "entities_indexed": self.entities_indexed,
            "entities_changed": self.entities_changed,
            "documents_indexed": self.documents_indexed,
            "chunks_indexed": self.chunks_indexed,
            "embedding_model": self.embedding_model,
            "embedding_dim": self.embedding_dim,
            "changed_entity_ids": list(self.changed_entity_ids),
        }


class IndexingService:
    """Orchestrates AST parsing, heading-based chunking, CPU embedding, and tenant persistence."""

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

    async def index_batch(
        self,
        *,
        tenant_schema: str,
        repository_id: UUID | None = None,
        commit_sha: str | None = None,
        files: list[dict[str, Any]] | None = None,
        documents: list[dict[str, Any]] | None = None,
    ) -> IndexingSummary:
        """Parse source files into `code_entities` and embed docs into `doc_embeddings`."""
        source_files = files or []
        docs = documents or []

        files_indexed = 0
        entities_indexed = 0
        entities_changed = 0
        changed_entity_ids: list[str] = []
        documents_indexed = 0
        chunks_indexed = 0

        # Pre-compute embeddings outside DB transaction to avoid holding connections during CPU work
        prepared_docs: list[tuple[UUID, list, list[list[float]]]] = []
        for doc in docs:
            doc_id = UUID(str(doc["document_id"]))
            content_md = str(doc["content_markdown"])
            title = doc.get("title")
            modality = str(doc.get("source_modality") or "TEXT")

            chunks = chunk_markdown(
                content_md,
                document_title=title,
                max_chars=self.settings.chunk_max_chars,
                overlap_chars=self.settings.chunk_overlap_chars,
                source_modality=modality,
            )
            vectors = (
                await asyncio.to_thread(
                    self.embedding_provider.embed_texts,
                    [c.chunk_text for c in chunks],
                )
                if chunks
                else []
            )
            prepared_docs.append((doc_id, chunks, vectors))

        # Parse ASTs outside DB transaction as well
        prepared_files: list[tuple[str, str, list]] = []
        for f in source_files:
            file_path = str(f["file_path"])
            content = str(f["content"])
            lang_hint = f.get("language")
            parsed = parse_source(content, language=lang_hint, file_path=file_path)
            prepared_files.append((file_path, parsed.language, parsed.entities))

        async with tenant_session(tenant_schema, db_manager=self._db_manager) as session:
            for file_path, language, ast_entities in prepared_files:
                res = await upsert_code_entities(
                    session,
                    file_path=file_path,
                    language=language,
                    entities=ast_entities,
                    repository_id=repository_id,
                    commit_sha=commit_sha,
                )
                files_indexed += 1
                entities_indexed += res.saved_count
                entities_changed += len(res.changed_entity_ids)
                changed_entity_ids.extend(str(eid) for eid in res.changed_entity_ids)

            for doc_id, chunks, vectors in prepared_docs:
                inserted = await replace_document_embeddings(
                    session,
                    document_id=doc_id,
                    chunks=chunks,
                    embeddings=vectors,
                )
                documents_indexed += 1
                chunks_indexed += inserted

        summary = IndexingSummary(
            tenant_schema=tenant_schema,
            files_indexed=files_indexed,
            entities_indexed=entities_indexed,
            entities_changed=entities_changed,
            documents_indexed=documents_indexed,
            chunks_indexed=chunks_indexed,
            embedding_model=self.embedding_provider.model_name,
            embedding_dim=self.embedding_provider.dimension,
            changed_entity_ids=changed_entity_ids,
        )
        logger.info(
            "Indexed tenant=%s files=%d entities=%d changed=%d docs=%d chunks=%d",
            tenant_schema,
            files_indexed,
            entities_indexed,
            entities_changed,
            documents_indexed,
            chunks_indexed,
        )
        return summary
