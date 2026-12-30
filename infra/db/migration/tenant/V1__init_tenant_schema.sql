-- =====================================================================
-- LD-106 | V1__init_tenant_schema.sql
-- 9 bang nghiep vu cho MOI schema tenant (tenant_template, tenant_ws_demo,
-- tenant_<workspace>...). File KHONG gan cung ten schema: ten schema duoc
-- truyen vao qua Flyway placeholder ${tenant_schema}.
--
-- Chay (xem README):
--   flyway -schemas=<tenant_schema> -defaultSchema=<tenant_schema>
--          -placeholders.tenant_schema=<tenant_schema> migrate
--
-- Quy tac kien truc so 2: moi truy van chay voi
--   SET search_path TO <tenant_schema>, public;
-- Chi chap nhan ten schema khop ^tenant_[a-z0-9_]{6,40}$.
-- =====================================================================

SET search_path TO ${tenant_schema}, public;

CREATE TABLE repositories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider VARCHAR(30) DEFAULT 'GITHUB',
    external_repo_id VARCHAR(100) NOT NULL,
    installation_id VARCHAR(100),
    full_name VARCHAR(255) NOT NULL,
    default_branch VARCHAR(100) DEFAULT 'main',
    connection_status VARCHAR(30) DEFAULT 'CONNECTED',
    auto_update_enabled BOOLEAN DEFAULT TRUE,
    merge_policy VARCHAR(20) DEFAULT 'WARN' CHECK (merge_policy IN ('NONE','WARN','BLOCK')),
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE code_entities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    repository_id UUID REFERENCES repositories(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    entity_type VARCHAR(30) NOT NULL,
    entity_name VARCHAR(255) NOT NULL,
    signature_hash VARCHAR(64) NOT NULL,
    body_hash VARCHAR(64) NOT NULL,
    language VARCHAR(30) NOT NULL,
    start_line INT,
    end_line INT,
    is_documented BOOLEAN DEFAULT FALSE,
    last_commit_sha VARCHAR(64),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_code_entities_repo_path ON code_entities(repository_id, file_path);

CREATE TABLE doc_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    doc_type VARCHAR(50) NOT NULL,
    version INT DEFAULT 1,
    structure_schema JSONB NOT NULL,
    ai_formatting_rules TEXT,
    require_manager_approval BOOLEAN DEFAULT TRUE,
    auto_apply_enabled BOOLEAN DEFAULT FALSE,
    is_default BOOLEAN DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    repository_id UUID REFERENCES repositories(id) ON DELETE CASCADE,
    template_id UUID REFERENCES doc_templates(id),
    title VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    doc_format VARCHAR(20) DEFAULT 'MARKDOWN',
    current_version INT DEFAULT 1,
    published_version INT,
    status VARCHAR(30) DEFAULT 'DRAFT' CHECK (
        status IN ('DRAFT','IN_REVIEW','PENDING_MANAGER','APPROVED','REJECTED','PUBLISHED')
    ),
    owner_user_id UUID,
    auto_update_enabled BOOLEAN DEFAULT TRUE,
    search_vector TSVECTOR,                      -- Tim kiem toan van < 1 giay
    -- BO SUNG so voi DDL goc (theo gop y cua TV6: loc theo thoi gian nop):
    submitted_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_documents_fts ON documents USING GIN (search_vector);
CREATE INDEX idx_documents_status ON documents(status);
CREATE INDEX idx_documents_repo ON documents(repository_id);
CREATE INDEX idx_documents_template ON documents(template_id);

CREATE TABLE document_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    version_number INT NOT NULL,
    content_markdown TEXT NOT NULL,
    diff_from_previous TEXT,
    actor_role VARCHAR(20) NOT NULL CHECK (actor_role IN ('AI','DEVELOPER','STAFF','MANAGER','TECH_LEAD')),
    actor_user_id UUID,
    trigger_type VARCHAR(30) NOT NULL,
    trigger_ref VARCHAR(100),
    grounding_evidence JSONB,
    confidence_score NUMERIC(4,3),
    -- Tamper-Evident Hash Chain:
    -- current_hash = SHA256(prev_hash + content_markdown + actor_role
    --                       + actor_user_id + trigger_ref + timestamp)
    prev_hash VARCHAR(64) NOT NULL,
    current_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (document_id, version_number)
);

CREATE TABLE document_reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_version_id UUID REFERENCES document_versions(id) ON DELETE CASCADE,
    reviewer_id UUID NOT NULL,
    reviewer_role VARCHAR(20) NOT NULL CHECK (reviewer_role IN ('STAFF','MANAGER')),
    decision VARCHAR(20) NOT NULL CHECK (decision IN ('APPROVED','REJECTED','CHANGES_REQUESTED')),
    inline_comments JSONB,
    summary_note TEXT,
    reviewed_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_document_reviews_version ON document_reviews(document_version_id);

CREATE TABLE drift_alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    repository_id UUID REFERENCES repositories(id) ON DELETE CASCADE,
    document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
    pr_number INT,
    commit_sha VARCHAR(64) NOT NULL,
    drift_type VARCHAR(20) NOT NULL CHECK (drift_type IN ('REFERENTIAL','SIGNATURE','SEMANTIC')),
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
    confidence_score NUMERIC(4,3) NOT NULL,
    explanation TEXT NOT NULL,
    grounding_evidence JSONB NOT NULL,
    suggested_patch TEXT,
    status VARCHAR(20) DEFAULT 'OPEN' CHECK (status IN ('OPEN','ACCEPTED','DISMISSED','RESOLVED')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);
CREATE INDEX idx_drift_alerts_status ON drift_alerts(status, severity);

CREATE TABLE doc_code_links (
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    code_entity_id UUID REFERENCES code_entities(id) ON DELETE CASCADE,
    link_strength NUMERIC(4,3) DEFAULT 1.000,
    PRIMARY KEY (document_id, code_entity_id)
);

CREATE TABLE doc_embeddings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index INT NOT NULL,
    chunk_text TEXT NOT NULL,
    source_modality VARCHAR(20) DEFAULT 'TEXT',  -- TEXT, PDF_OCR, DIAGRAM_VISION
    embedding VECTOR(384) NOT NULL,              -- Khop model BAAI/bge-small-en-v1.5
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_doc_embeddings_hnsw ON doc_embeddings USING hnsw (embedding vector_cosine_ops);

-- =====================================================================
-- TRIGGER tu dong cap nhat documents.search_vector (tim kiem toan van)
-- Dung cau hinh 'simple' vi PostgreSQL khong co san tu dien tieng Viet.
-- Trong so: tieu de A > noi dung B > duong dan file C.
-- Hai ham gan SET search_path rieng de chay dung schema tenant du session
-- goi no dang o schema nao.
-- =====================================================================

CREATE OR REPLACE FUNCTION fn_documents_search_vector() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ${tenant_schema}, public
AS $$
DECLARE
    v_content TEXT;
BEGIN
    SELECT content_markdown INTO v_content
      FROM document_versions
     WHERE document_id = NEW.id
     ORDER BY version_number DESC
     LIMIT 1;

    NEW.search_vector :=
          setweight(to_tsvector('simple', coalesce(NEW.title, '')), 'A')
       || setweight(to_tsvector('simple', coalesce(v_content, '')), 'B')
       || setweight(to_tsvector('simple', coalesce(NEW.file_path, '')), 'C');
    RETURN NEW;
END
$$;

CREATE TRIGGER trg_documents_search_vector
    BEFORE INSERT OR UPDATE OF title, file_path ON documents
    FOR EACH ROW EXECUTE FUNCTION fn_documents_search_vector();

-- Khi them phien ban moi (noi dung doi) -> cap nhat lai search_vector
CREATE OR REPLACE FUNCTION fn_document_versions_search_vector() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ${tenant_schema}, public
AS $$
BEGIN
    UPDATE documents d
       SET search_vector =
              setweight(to_tsvector('simple', coalesce(d.title, '')), 'A')
           || setweight(to_tsvector('simple', coalesce(NEW.content_markdown, '')), 'B')
           || setweight(to_tsvector('simple', coalesce(d.file_path, '')), 'C')
     WHERE d.id = NEW.document_id;
    RETURN NEW;
END
$$;

CREATE TRIGGER trg_document_versions_search_vector
    AFTER INSERT ON document_versions
    FOR EACH ROW EXECUTE FUNCTION fn_document_versions_search_vector();
