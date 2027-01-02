from app.db import (
    EMBEDDING_DIMENSION,
    CodeEntityRecord,
    DocCodeLinkRecord,
    DocEmbeddingRecord,
)


def test_doc_embeddings_declares_hnsw_cosine_index_and_384_dim() -> None:
    table = DocEmbeddingRecord.__table__
    assert table.name == "doc_embeddings"
    assert table.c.embedding.type.dim == EMBEDDING_DIMENSION == 384

    indexes = {idx.name: idx for idx in table.indexes}
    assert "idx_doc_embeddings_hnsw" in indexes
    hnsw = indexes["idx_doc_embeddings_hnsw"]
    assert hnsw.dialect_options["postgresql"]["using"] == "hnsw"
    assert hnsw.dialect_options["postgresql"]["ops"] == {"embedding": "vector_cosine_ops"}


def test_code_entities_and_doc_code_links_match_tenant_schema() -> None:
    ce_table = CodeEntityRecord.__table__
    assert ce_table.name == "code_entities"
    assert "idx_code_entities_repo_path" in {idx.name for idx in ce_table.indexes}
    assert {"signature_hash", "body_hash", "entity_type", "entity_name"} <= set(ce_table.c.keys())

    link_table = DocCodeLinkRecord.__table__
    assert link_table.name == "doc_code_links"
    assert {col.name for col in link_table.primary_key.columns} == {
        "document_id",
        "code_entity_id",
    }
    assert "link_strength" in link_table.c
