from __future__ import annotations

import logging
import math
import threading
from abc import ABC, abstractmethod
from collections.abc import Sequence

from app.core.config import Settings, get_settings
from app.db.models import EMBEDDING_DIMENSION

logger = logging.getLogger(__name__)


class EmbeddingProvider(ABC):
    """Abstract provider generating fixed 384-dimensional CPU embeddings."""

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Identifier of the underlying embedding model."""

    @property
    @abstractmethod
    def dimension(self) -> int:
        """Expected embedding vector dimension."""

    @abstractmethod
    def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        """Embed a batch of texts into normalized float vectors."""

    def embed_query(self, text: str) -> list[float]:
        """Embed a single search query."""
        return self.embed_texts([text])[0]


def normalize_vector(vec: Sequence[float]) -> list[float]:
    """L2-normalize a vector for deterministic cosine similarity."""
    norm = math.sqrt(sum(v * v for v in vec))
    if norm == 0.0:
        return [0.0 for _ in vec]
    return [float(v / norm) for v in vec]


class FastEmbedProvider(EmbeddingProvider):
    """Lightweight CPU-only ONNX embedding provider using FastEmbed (0 MB VRAM).

    Defaults to `BAAI/bge-small-en-v1.5` (384 dims, matching V1__init_tenant_schema.sql)
    and lazily loads model weights on first call so container boot and /health remain light.
    Also supports `sentence-transformers/all-MiniLM-L6-v2` via `EMBEDDING_MODEL`.
    """

    def __init__(
        self,
        model_name: str | None = None,
        *,
        expected_dim: int = EMBEDDING_DIMENSION,
        cache_dir: str | None = None,
    ) -> None:
        settings = get_settings()
        self._model_name = model_name or settings.embedding_model
        self._expected_dim = expected_dim
        self._cache_dir = cache_dir if cache_dir is not None else settings.embedding_cache_dir
        self._model = None
        self._lock = threading.Lock()

    @property
    def model_name(self) -> str:
        return self._model_name

    @property
    def dimension(self) -> int:
        return self._expected_dim

    def _load_model(self):
        if self._model is not None:
            return self._model
        with self._lock:
            if self._model is None:
                from fastembed import TextEmbedding

                logger.info(
                    "Loading CPU embedding model via fastembed: model=%s cache_dir=%s",
                    self._model_name,
                    self._cache_dir,
                )
                kwargs = {"model_name": self._model_name}
                if self._cache_dir:
                    kwargs["cache_dir"] = self._cache_dir
                self._model = TextEmbedding(**kwargs)
        return self._model

    def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        if not texts:
            return []

        model = self._load_model()
        vectors: list[list[float]] = []
        for raw_vec in model.embed(list(texts)):
            vec = [float(x) for x in raw_vec]
            if len(vec) != self._expected_dim:
                raise ValueError(
                    f"Embedding model {self._model_name!r} returned {len(vec)} dims, "
                    f"expected {self._expected_dim}."
                )
            vectors.append(normalize_vector(vec))
        return vectors


_default_provider: EmbeddingProvider | None = None


def get_embedding_provider(settings: Settings | None = None) -> EmbeddingProvider:
    """Return the process-wide lazy-loaded CPU embedding provider."""
    global _default_provider
    if _default_provider is None:
        cfg = settings or get_settings()
        _default_provider = FastEmbedProvider(
            model_name=cfg.embedding_model,
            expected_dim=cfg.embedding_dim,
            cache_dir=cfg.embedding_cache_dir,
        )
    return _default_provider


def set_embedding_provider(provider: EmbeddingProvider | None) -> None:
    """Override the default embedding provider (useful for testing)."""
    global _default_provider
    _default_provider = provider
