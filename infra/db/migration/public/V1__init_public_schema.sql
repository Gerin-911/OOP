-- =====================================================================
-- LD-106 | V1__init_public_schema.sql
-- 5 bang toan cuc trong schema public (dung chung moi Workspace).
-- Nguon: Tai lieu thiet ke muc 4.4 (giu nguyen cot), them index phu tro.
-- Chay: Flyway voi -schemas=public
-- =====================================================================

CREATE TABLE public.users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    full_name VARCHAR(150) NOT NULL,
    avatar_url TEXT,
    github_user_id VARCHAR(100) UNIQUE,
    github_oauth_token_enc TEXT,                 -- Ma hoa AES-256-GCM
    zalo_user_id VARCHAR(100),                   -- Thong bao Zalo OA Webhook
    expo_push_token VARCHAR(255),                -- Push Notification Mobile Companion
    notification_prefs JSONB DEFAULT '{"email": true, "zalo": true, "slack": false}'::jsonb,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.workspaces (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    schema_name VARCHAR(63) UNIQUE NOT NULL,     -- VD: tenant_ws_8f92a1
    plan_tier VARCHAR(30) DEFAULT 'FREE',
    monthly_token_quota BIGINT DEFAULT 500000,
    tokens_used BIGINT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID REFERENCES public.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    -- Chan SQL Injection khi ghep ten schema (quy tac kien truc so 2)
    CONSTRAINT chk_workspaces_schema_name CHECK (schema_name ~ '^tenant_[a-z0-9_]{6,40}$')
);

CREATE TABLE public.workspace_members (
    workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    role VARCHAR(30) NOT NULL CHECK (role IN ('DEVELOPER','STAFF','MANAGER','TECH_LEAD','ADMIN')),
    delegated_to_user_id UUID REFERENCES public.users(id),
    delegation_expires_at TIMESTAMPTZ,
    joined_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX idx_workspace_members_user ON public.workspace_members(user_id);

CREATE TABLE public.payment_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
    order_code VARCHAR(64) UNIQUE NOT NULL,
    amount_vnd BIGINT NOT NULL,
    plan_target VARCHAR(30) NOT NULL,
    vietqr_payload TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING','PAID','EXPIRED','FAILED')),
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.system_audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_id UUID REFERENCES public.users(id),
    action VARCHAR(100) NOT NULL,
    target_resource VARCHAR(150),
    metadata JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_system_audit_logs_created ON public.system_audit_logs(created_at DESC);
