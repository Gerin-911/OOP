ALTER TABLE public.workspaces
    ADD COLUMN IF NOT EXISTS plan_tier VARCHAR(32) NOT NULL DEFAULT 'FREE',
    ADD COLUMN IF NOT EXISTS monthly_token_quota BIGINT NOT NULL DEFAULT 100000,
    ADD COLUMN IF NOT EXISTS tokens_used BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS tenant_schema VARCHAR(63);

ALTER TABLE public.workspace_members
    ADD COLUMN IF NOT EXISTS delegated_to_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.workspace_invitations (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL,
    invited_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token VARCHAR(128) NOT NULL UNIQUE,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_invitations_workspace_id
    ON public.workspace_invitations(workspace_id);
CREATE INDEX IF NOT EXISTS idx_workspace_invitations_email
    ON public.workspace_invitations(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_workspace_invitations_status
    ON public.workspace_invitations(status);
