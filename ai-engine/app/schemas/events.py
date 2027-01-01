from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal
from uuid import uuid4

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator

from app.db.tenant import validate_tenant_schema


class BaseAIRequest(BaseModel):
    """Common envelope shared across all AI Engine Kafka request topics."""

    model_config = ConfigDict(populate_by_name=True, extra="allow")

    job_id: str = Field(
        default_factory=lambda: str(uuid4()),
        validation_alias=AliasChoices("job_id", "jobId"),
    )
    tenant_schema: str = Field(
        validation_alias=AliasChoices("tenant_schema", "tenantSchema"),
    )
    workspace_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("workspace_id", "workspaceId"),
    )
    repo_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("repo_id", "repoId"),
    )
    payload: dict[str, Any] = Field(default_factory=dict)

    @field_validator("tenant_schema")
    @classmethod
    def _validate_schema(cls, value: str) -> str:
        return validate_tenant_schema(value)


class DriftAnalysisRequest(BaseAIRequest):
    """Payload consumed from `ai.drift.requests`."""

    pr_number: int = Field(
        ge=1,
        validation_alias=AliasChoices("pr_number", "prNumber"),
    )
    repository: str | None = None
    base_branch: str | None = Field(
        default=None,
        validation_alias=AliasChoices("base_branch", "baseBranch"),
    )
    head_branch: str | None = Field(
        default=None,
        validation_alias=AliasChoices("head_branch", "headBranch"),
    )
    commit_sha: str | None = Field(
        default=None,
        validation_alias=AliasChoices("commit_sha", "commitSha"),
    )
    diff_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices("diff_url", "diffUrl"),
    )


class DocGenRequest(BaseAIRequest):
    """Payload consumed from `ai.docgen.requests`."""

    template_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("template_id", "templateId"),
    )
    target_paths: list[str] = Field(
        default_factory=list,
        validation_alias=AliasChoices("target_paths", "targetPaths"),
    )


class IndexingFileInput(BaseModel):
    """Source file payload carried inside `ai.indexing.requests`."""

    model_config = ConfigDict(populate_by_name=True)

    file_path: str = Field(validation_alias=AliasChoices("file_path", "filePath"))
    content: str
    language: str | None = None


class IndexingDocumentInput(BaseModel):
    """Markdown document payload carried inside `ai.indexing.requests`."""

    model_config = ConfigDict(populate_by_name=True)

    document_id: str = Field(validation_alias=AliasChoices("document_id", "documentId"))
    content_markdown: str = Field(
        validation_alias=AliasChoices("content_markdown", "contentMarkdown", "content")
    )
    title: str | None = None
    source_modality: str = Field(
        default="TEXT",
        validation_alias=AliasChoices("source_modality", "sourceModality"),
    )


class RepoIndexingRequest(BaseAIRequest):
    """Payload consumed from `ai.indexing.requests`."""

    commit_sha: str | None = Field(
        default=None,
        validation_alias=AliasChoices("commit_sha", "commitSha"),
    )
    branch: str | None = None
    changed_files: list[str] = Field(
        default_factory=list,
        validation_alias=AliasChoices("changed_files", "changedFiles"),
    )
    files: list[IndexingFileInput] = Field(default_factory=list)
    documents: list[IndexingDocumentInput] = Field(default_factory=list)


class AIAnalysisResult(BaseModel):
    """Result envelope produced to `ai.analysis.results`."""

    model_config = ConfigDict(populate_by_name=True)

    job_id: str
    source_topic: str
    task_type: Literal["drift", "docgen", "indexing"]
    tenant_schema: str
    pr_number: int | None = None
    workspace_id: str | None = None
    repo_id: str | None = None
    status: Literal["ACCEPTED", "COMPLETED", "FAILED"]
    result: dict[str, Any] = Field(default_factory=dict)
    error: str | None = None
    processed_at: datetime = Field(default_factory=lambda: datetime.now(UTC))

    @field_validator("tenant_schema")
    @classmethod
    def _validate_schema(cls, value: str) -> str:
        return validate_tenant_schema(value)
