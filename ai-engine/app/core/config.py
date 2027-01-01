from __future__ import annotations

from functools import lru_cache
from urllib.parse import urlsplit, urlunsplit

from pydantic import Field, computed_field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_async_database_url(url: str) -> str:
    """Normalize PostgreSQL URL schemes to SQLAlchemy's asyncpg driver scheme."""
    raw = url.strip()
    if not raw:
        raise ValueError("DATABASE_URL must not be empty")

    parsed = urlsplit(raw)
    scheme = parsed.scheme.lower()
    if scheme in {"postgresql", "postgres"}:
        return urlunsplit(
            ("postgresql+asyncpg", parsed.netloc, parsed.path, parsed.query, parsed.fragment)
        )
    if scheme == "postgresql+asyncpg":
        return raw
    return raw


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "livingdocs-ai-engine"
    app_version: str = "0.1.0"
    app_env: str = "development"
    log_level: str = "INFO"
    host: str = "0.0.0.0"
    port: int = 8000

    # PostgreSQL + pgvector
    database_url: str = "postgresql+asyncpg://livingdocs:cisco@localhost:5432/livingdocs_db"
    db_pool_size: int = Field(default=5, ge=1, le=50)
    db_max_overflow: int = Field(default=5, ge=0, le=50)
    db_pool_timeout: int = Field(default=30, ge=1, le=120)
    db_pool_recycle: int = Field(default=1800, ge=60)
    db_command_timeout: float = Field(default=30.0, gt=0)
    db_echo: bool = False
    default_tenant_schema: str = "public"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Kafka
    kafka_bootstrap_servers: str = "localhost:9092"
    kafka_consumer_group: str = "ai-engine-workers"
    kafka_client_id: str = "livingdocs-ai-engine"
    kafka_auto_offset_reset: str = "earliest"
    kafka_enable_worker: bool = True
    kafka_retry_initial_seconds: float = Field(default=2.0, gt=0)
    kafka_retry_max_seconds: float = Field(default=30.0, gt=0)

    kafka_topic_drift_requests: str = "ai.drift.requests"
    kafka_topic_docgen_requests: str = "ai.docgen.requests"
    kafka_topic_indexing_requests: str = "ai.indexing.requests"
    kafka_topic_analysis_results: str = "ai.analysis.results"

    # LLM Providers (optional at scaffold stage; consumed by FreeLLMRouter)
    github_models_tokens: str = ""
    groq_api_keys: str = ""
    gemini_api_keys: str = ""
    ollama_base_url: str = "http://host.docker.internal:11434/v1"
    ollama_model: str = "qwen2.5-coder:3b"

    # Health checks
    healthcheck_timeout_seconds: float = Field(default=2.0, gt=0)

    # Embeddings & RAG (CPU-only ONNX via fastembed; VECTOR(384) per V1__init_tenant_schema.sql)
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    embedding_dim: int = Field(default=384, ge=1)
    embedding_cache_dir: str | None = None
    chunk_max_chars: int = Field(default=1200, ge=100, le=8000)
    chunk_overlap_chars: int = Field(default=120, ge=0, le=1000)
    rag_default_top_k: int = Field(default=5, ge=1, le=50)
    rag_vector_weight: float = Field(default=0.55, ge=0.0, le=1.0)
    rag_link_weight: float = Field(default=0.45, ge=0.0, le=1.0)

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalize_db_url(cls, value: str) -> str:
        return normalize_async_database_url(value)

    @field_validator("log_level", mode="before")
    @classmethod
    def _normalize_log_level(cls, value: str) -> str:
        return str(value).strip().upper()

    @computed_field
    @property
    def request_topics(self) -> tuple[str, str, str]:
        """The three Kafka request topics consumed by ai-engine."""
        return (
            self.kafka_topic_drift_requests,
            self.kafka_topic_docgen_requests,
            self.kafka_topic_indexing_requests,
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings singleton."""
    return Settings()
