from __future__ import annotations

from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

LanguageName = Literal["java", "python", "typescript", "tsx", "javascript"]
EntityKind = Literal[
    "class",
    "interface",
    "enum",
    "record",
    "method",
    "constructor",
    "function",
    "component",
    "endpoint",
]


class ASTEntity(BaseModel):
    """Structured code entity extracted strictly from a tree-sitter AST."""

    model_config = ConfigDict(populate_by_name=True)

    kind: EntityKind
    name: str
    qualified_name: str
    parent_name: str | None = None
    start_line: int = Field(ge=1)
    end_line: int = Field(ge=1)
    signature: str
    signature_hash: str
    body_hash: str
    parameters: list[str] = Field(default_factory=list)
    return_type: str | None = None
    decorators: list[str] = Field(default_factory=list)
    http_method: str | None = None
    path: str | None = None
    is_async: bool = False


class ASTParseRequest(BaseModel):
    """Request payload for POST /internal/ast/parse."""

    model_config = ConfigDict(populate_by_name=True)

    source_code: str = Field(validation_alias=AliasChoices("source_code", "code"))
    language: LanguageName | None = None
    file_path: str | None = Field(
        default=None,
        validation_alias=AliasChoices("file_path", "filePath"),
    )


class ASTParseResponse(BaseModel):
    """Parsed AST entities and CPU timing returned by POST /internal/ast/parse."""

    language: LanguageName
    file_path: str | None = None
    line_count: int = Field(ge=0)
    parse_time_ms: float = Field(ge=0.0)
    device: Literal["cpu"] = "cpu"
    vram_mb: float = 0.0
    has_syntax_errors: bool = False
    classes: list[ASTEntity] = Field(default_factory=list)
    methods: list[ASTEntity] = Field(default_factory=list)
    components: list[ASTEntity] = Field(default_factory=list)
    endpoints: list[ASTEntity] = Field(default_factory=list)
    entities: list[ASTEntity] = Field(default_factory=list)
