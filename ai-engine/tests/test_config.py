from app.core.config import Settings, normalize_async_database_url


def test_normalize_async_database_url_converts_postgresql_schemes() -> None:
    assert (
        normalize_async_database_url("postgresql://livingdocs:cisco@postgres:5432/livingdocs_db")
        == "postgresql+asyncpg://livingdocs:cisco@postgres:5432/livingdocs_db"
    )
    assert (
        normalize_async_database_url("postgres://user:pass@db:5432/app")
        == "postgresql+asyncpg://user:pass@db:5432/app"
    )
    assert (
        normalize_async_database_url("postgresql+asyncpg://user:pass@db:5432/app")
        == "postgresql+asyncpg://user:pass@db:5432/app"
    )


def test_settings_exposes_three_request_topics_and_result_topic() -> None:
    cfg = Settings(
        database_url="postgresql://livingdocs:cisco@postgres:5432/livingdocs_db",
        kafka_enable_worker=False,
    )
    assert cfg.database_url.startswith("postgresql+asyncpg://")
    assert cfg.request_topics == (
        "ai.drift.requests",
        "ai.docgen.requests",
        "ai.indexing.requests",
    )
    assert cfg.kafka_topic_analysis_results == "ai.analysis.results"
