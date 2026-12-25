from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from app.ast.factory import parse_source
from app.schemas.ast import ASTParseRequest, ASTParseResponse

router = APIRouter(prefix="/internal/ast", tags=["ast"])


@router.post(
    "/parse",
    response_model=ASTParseResponse,
    status_code=status.HTTP_200_OK,
    summary="Parse Java or Python source code using CPU-only tree-sitter AST",
)
def parse_ast(payload: ASTParseRequest) -> ASTParseResponse:
    """Extract classes, methods/functions, HTTP endpoints, and SHA-256 hashes."""
    try:
        return parse_source(
            payload.source_code,
            language=payload.language,
            file_path=payload.file_path,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
