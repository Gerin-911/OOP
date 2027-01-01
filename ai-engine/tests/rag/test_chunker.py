from app.rag.chunker import chunk_markdown


def test_chunk_markdown_splits_by_headings_and_preserves_breadcrumbs() -> None:
    doc = """# LivingDocs API

Intro text for API.

## Authentication

Use JWT Bearer tokens.

### Login Endpoint

POST /api/v1/auth/login returns access and refresh tokens.

## Drift Detection

Runs asynchronously via Kafka.
"""
    chunks = chunk_markdown(doc, max_chars=1200)
    assert [c.chunk_index for c in chunks] == [0, 1, 2, 3]
    assert [c.heading for c in chunks] == [
        "LivingDocs API",
        "LivingDocs API > Authentication",
        "LivingDocs API > Authentication > Login Endpoint",
        "LivingDocs API > Drift Detection",
    ]
    assert "POST /api/v1/auth/login" in chunks[2].chunk_text


def test_chunk_markdown_ignores_hash_comments_inside_fenced_code_blocks() -> None:
    doc = """# Setup Guide

Run these commands:

```bash
# this is a shell comment, not a heading
cp .env.example .env
# another comment
docker compose up -d
```

Done.
"""
    chunks = chunk_markdown(doc, max_chars=1200)
    assert len(chunks) == 1
    assert chunks[0].heading == "Setup Guide"
    assert "# this is a shell comment" in chunks[0].chunk_text


def test_chunk_markdown_splits_oversized_section_and_handles_empty() -> None:
    assert chunk_markdown("   \n\n  ") == []

    long_para = "Paragraph line content. " * 25
    doc = f"# Big Section\n\n{long_para}\n\n{long_para}\n\n{long_para}"
    chunks = chunk_markdown(doc, max_chars=300, overlap_chars=40)
    assert len(chunks) >= 3
    assert all(c.heading == "Big Section" for c in chunks)
    assert all(len(c.chunk_text) <= 320 for c in chunks)
