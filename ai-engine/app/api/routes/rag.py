from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status

from app.rag.indexing_service import IndexingService
from app.rag.retrieval import HybridRetrievalService
from app.schemas.rag import (
    ImpactedChunkResponse,
    ImpactedDocsRequest,
    ImpactedDocsResponse,
    RAGIndexRequest,
    RAGIndexResponse,
)

router = APIRouter(prefix="/internal/rag", tags=["rag"])


def _get_indexing_service(request: Request) -> IndexingService:
    service = getattr(request.app.state, "indexing_service", None)
    if service is None:
        settings = getattr(request.app.state, "settings", None)
        db_manager = getattr(request.app.state, "db_manager", None)
        service = IndexingService(settings, db_manager=db_manager)
    return service


def _get_retrieval_service(request: Request) -> HybridRetrievalService:
    service = getattr(request.app.state, "retrieval_service", None)
    if service is None:
        settings = getattr(request.app.state, "settings", None)
        db_manager = getattr(request.app.state, "db_manager", None)
        service = HybridRetrievalService(settings, db_manager=db_manager)
    return service


@router.post(
    "/index",
    response_model=RAGIndexResponse,
    status_code=status.HTTP_200_OK,
    summary="Parse AST entities and index 384-dim document embeddings into tenant schema",
)
async def index_entities_and_docs(
    payload: RAGIndexRequest,
    request: Request,
) -> RAGIndexResponse:
    """Persist code_entities and doc_embeddings under the caller's tenant schema."""
    try:
        service = _get_indexing_service(request)
        summary = await service.index_batch(
            tenant_schema=payload.tenant_schema,
            repository_id=payload.repository_id,
            commit_sha=payload.commit_sha,
            files=[f.model_dump() for f in payload.files],
            documents=[d.model_dump() for d in payload.documents],
        )
        return RAGIndexResponse(**summary.to_dict())
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc


@router.post(
    "/impacted-docs",
    response_model=ImpactedDocsResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve top-K impacted documentation chunks using pgvector + doc_code_links",
)
async def find_impacted_docs(
    payload: ImpactedDocsRequest,
    request: Request,
) -> ImpactedDocsResponse:
    """Hybrid search combining pgvector cosine similarity with direct `doc_code_links`."""
    try:
        service = _get_retrieval_service(request)
        entity, query_text, chunks = await service.find_impacted_chunks(
            tenant_schema=payload.tenant_schema,
            code_entity_id=payload.code_entity_id,
            top_k=payload.top_k,
            query_text=payload.query_text,
            vector_weight=payload.vector_weight,
            link_weight=payload.link_weight,
        )
    except LookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    return ImpactedDocsResponse(
        tenant_schema=payload.tenant_schema,
        code_entity_id=entity.id,
        entity_type=entity.entity_type,
        entity_name=entity.entity_name,
        file_path=entity.file_path,
        query_text=query_text,
        top_k=payload.top_k,
        items=[
            ImpactedChunkResponse(
                chunk_id=c.chunk_id,
                document_id=c.document_id,
                chunk_index=c.chunk_index,
                chunk_text=c.chunk_text,
                source_modality=c.source_modality,
                vector_score=c.vector_score,
                link_strength=c.link_strength,
                hybrid_score=c.hybrid_score,
                match_source=c.match_source,
            )
            for c in chunks
        ],
    )
