from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from app.schemas.events import IndexingDocumentInput, IndexingFileInput


class RAGIndexRequest(BaseModel):
    """Payload for POST /internal/rag/index."""

    model_config = ConfigDict(populate_by_name=True)

    tenant_schema: str = Field(validation_alias=AliasChoices("tenant_schema", "tenantSchema"))
    repository_id: UUID | None = Field(
        default=None,
        validation_alias=AliasChoices("repository_id", "repositoryId"),
    )
    commit_sha: str | None = Field(
        default=None,
        validation_alias=AliasChoices("commit_sha", "commitSha"),
    )
    files: list[IndexingFileInput] = Field(default_factory=list)
    documents: list[IndexingDocumentInput] = Field(default_factory=list)


class RAGIndexResponse(BaseModel):
    """Indexing summary returned by POST /internal/rag/index."""

    tenant_schema: str
    files_indexed: int
    entities_indexed: int
    entities_changed: int
    documents_indexed: int
    chunks_indexed: int
    embedding_model: str
    embedding_dim: int
    changed_entity_ids: list[str] = Field(default_factory=list)


class ImpactedDocsRequest(BaseModel):
    """Payload for POST /internal/rag/impacted-docs."""

    model_config = ConfigDict(populate_by_name=True)

    tenant_schema: str = Field(validation_alias=AliasChoices("tenant_schema", "tenantSchema"))
    code_entity_id: UUID = Field(
        validation_alias=AliasChoices("code_entity_id", "codeEntityId")
    )
    top_k: int = Field(default=5, ge=1, le=50, validation_alias=AliasChoices("top_k", "topK"))
    query_text: str | None = Field(
        default=None,
        validation_alias=AliasChoices("query_text", "queryText"),
    )
    vector_weight: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        validation_alias=AliasChoices("vector_weight", "vectorWeight"),
    )
    link_weight: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        validation_alias=AliasChoices("link_weight", "linkWeight"),
    )


class ImpactedChunkResponse(BaseModel):
    """Ranked documentation chunk impacted by a changed code_entity."""

    chunk_id: UUID
    document_id: UUID
    chunk_index: int
    chunk_text: str
    source_modality: str
    vector_score: float
    link_strength: float
    hybrid_score: float
    match_source: Literal["hybrid", "link", "vector"]


class ImpactedDocsResponse(BaseModel):
    """Response payload for hybrid retrieval of impacted documentation chunks."""

    tenant_schema: str
    code_entity_id: UUID
    entity_type: str
    entity_name: str
    file_path: str
    query_text: str
    top_k: int
    items: list[ImpactedChunkResponse]
