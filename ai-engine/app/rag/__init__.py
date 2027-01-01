"""RAG chunking, CPU embedding, indexing persistence, and hybrid retrieval."""

from app.rag.chunker import DocumentChunk, chunk_markdown
from app.rag.embedder import (
    EmbeddingProvider,
    FastEmbedProvider,
    get_embedding_provider,
    normalize_vector,
    set_embedding_provider,
)
from app.rag.indexing_service import IndexingService, IndexingSummary
from app.rag.retrieval import (
    HybridRetrievalService,
    ImpactedChunk,
    build_entity_query_text,
    merge_and_rank_chunks,
)

__all__ = [
    "DocumentChunk",
    "EmbeddingProvider",
    "FastEmbedProvider",
    "HybridRetrievalService",
    "ImpactedChunk",
    "IndexingService",
    "IndexingSummary",
    "build_entity_query_text",
    "chunk_markdown",
    "get_embedding_provider",
    "merge_and_rank_chunks",
    "normalize_vector",
    "set_embedding_provider",
]
