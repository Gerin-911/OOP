-- =====================================================================
-- LD-106 | seed-dev-data.sql  (CHI DUNG CHO MOI TRUONG DEV, KHONG DEPLOY)
-- Chay SAU KHI da migrate public va tenant_ws_demo:
--   psql -U livingdocs -d livingdocs_db -f db/seed/seed-dev-data.sql
--
-- Tai khoan mau (mat khau chung: LivingDocs@123, ma hoa BCrypt):
--   dev@livingdocs.local       DEVELOPER
--   staff@livingdocs.local     STAFF
--   manager@livingdocs.local   MANAGER
--   techlead@livingdocs.local  TECH_LEAD
--   admin@livingdocs.local     ADMIN
-- =====================================================================

-- ---------------------------- PUBLIC --------------------------------
SET search_path TO public;

INSERT INTO users (id, email, password_hash, full_name) VALUES
 ('11111111-1111-4111-8111-111111111111','dev@livingdocs.local','$2b$10$0asuyWzUsLyDxtcl0wBSHuFsRxSxuJkb90xb4VMNHg/MpMEXEtyyK','Dev Demo'),
 ('22222222-2222-4222-8222-222222222222','staff@livingdocs.local','$2b$10$0asuyWzUsLyDxtcl0wBSHuFsRxSxuJkb90xb4VMNHg/MpMEXEtyyK','Staff Demo'),
 ('33333333-3333-4333-8333-333333333333','manager@livingdocs.local','$2b$10$0asuyWzUsLyDxtcl0wBSHuFsRxSxuJkb90xb4VMNHg/MpMEXEtyyK','Manager Demo'),
 ('44444444-4444-4444-8444-444444444444','techlead@livingdocs.local','$2b$10$0asuyWzUsLyDxtcl0wBSHuFsRxSxuJkb90xb4VMNHg/MpMEXEtyyK','Tech Lead Demo'),
 ('55555555-5555-4555-8555-555555555555','admin@livingdocs.local','$2b$10$0asuyWzUsLyDxtcl0wBSHuFsRxSxuJkb90xb4VMNHg/MpMEXEtyyK','Admin Demo')
ON CONFLICT (id) DO NOTHING;

INSERT INTO workspaces (id, name, slug, schema_name, plan_tier, created_by) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Demo Workspace','demo','tenant_ws_demo','FREE','55555555-5555-4555-8555-555555555555')
ON CONFLICT (id) DO NOTHING;

INSERT INTO workspace_members (workspace_id, user_id, role) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','DEVELOPER'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','STAFF'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','MANAGER'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','44444444-4444-4444-8444-444444444444','TECH_LEAD'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','55555555-5555-4555-8555-555555555555','ADMIN')
ON CONFLICT DO NOTHING;

-- ---------------------------- TENANT --------------------------------
SET search_path TO tenant_ws_demo, public;

INSERT INTO repositories (id, external_repo_id, installation_id, full_name, last_synced_at) VALUES
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','100200300','900100','livingdocs-demo/payment-service', '2026-12-18 08:00:00+00')
ON CONFLICT (id) DO NOTHING;

INSERT INTO code_entities (id, repository_id, file_path, entity_type, entity_name, signature_hash, body_hash, language, start_line, end_line, is_documented, last_commit_sha) VALUES
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','src/main/java/com/demo/UserService.java','METHOD','UserService.createUser',
   repeat('a',64), repeat('b',64),'java',20,48,TRUE,'9fceb02'),
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','src/main/java/com/demo/PaymentController.java','ENDPOINT','POST /payments',
   repeat('c',64), repeat('d',64),'java',10,40,FALSE,'9fceb02')
ON CONFLICT (id) DO NOTHING;

INSERT INTO doc_templates (id, name, doc_type, structure_schema, ai_formatting_rules, is_default, created_by) VALUES
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','API Reference mac dinh','API_REF',
   '{"sections":[{"heading":"Overview","placeholder":"{{entity.summary}}"},{"heading":"Parameters","placeholder":"{{entity.parameters}}"},{"heading":"Returns","placeholder":"{{entity.returns}}"}]}'::jsonb,
   'Viet bang Markdown. Moi tham so mot dong trong bang. Khong suy doan khi thieu thong tin.', TRUE,'44444444-4444-4444-8444-444444444444'),
 ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2','README mac dinh','README',
   '{"sections":[{"heading":"Introduction"},{"heading":"Installation"},{"heading":"Usage"}]}'::jsonb,
   NULL, FALSE,'44444444-4444-4444-8444-444444444444')
ON CONFLICT (id) DO NOTHING;

-- Tai lieu A: IN_REVIEW (2 phien ban, co Hash Chain) | Tai lieu B: DRAFT
INSERT INTO documents (id, repository_id, template_id, title, file_path, current_version, status, owner_user_id, submitted_at) VALUES
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'UserService API Reference','docs/api/user-service.md',2,'IN_REVIEW','11111111-1111-4111-8111-111111111111','2026-12-18 11:00:00+00'),
 ('dddddddd-dddd-4ddd-8ddd-ddddddddddd2','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
  'Payment Service README','README.md',1,'DRAFT','11111111-1111-4111-8111-111111111111',NULL)
ON CONFLICT (id) DO NOTHING;

-- Phien ban + Hash Chain. Cong thuc (phai TRUNG KHOP voi code Java cua TV3):
--   current_hash = hex(SHA256(prev_hash || content_markdown || actor_role
--                  || COALESCE(actor_user_id,'') || COALESCE(trigger_ref,'')
--                  || timestamp UTC dang 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
DO $$
DECLARE
    v_doc   CONSTANT UUID := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    v_doc2  CONSTANT UUID := 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2';
    v_dev   CONSTANT UUID := '11111111-1111-4111-8111-111111111111';
    v_zero  CONSTANT TEXT := repeat('0', 64);
    v_ts1   CONSTANT TIMESTAMPTZ := '2026-12-18 09:00:00+00';
    v_ts2   CONSTANT TIMESTAMPTZ := '2026-12-18 10:30:00+00';
    v_ts3   CONSTANT TIMESTAMPTZ := '2026-12-18 09:15:00+00';
    v_c1    CONSTANT TEXT := E'# UserService API\n\n## createUser\nTao nguoi dung moi tu email va mat khau.\n';
    v_c2    CONSTANT TEXT := E'# UserService API\n\n## createUser\nTao nguoi dung moi tu email va mat khau.\n\n| Tham so | Kieu | Mo ta |\n|---|---|---|\n| email | string | Email dang nhap |\n| password | string | Mat khau (toi thieu 8 ky tu) |\n';
    v_c3    CONSTANT TEXT := E'# Payment Service\n\nDich vu xu ly thanh toan.\n';
    v_h1 TEXT;
    v_h2 TEXT;
    v_h3 TEXT;
    v_ver1 UUID := 'abcdef01-0000-4000-8000-000000000001';
BEGIN
    IF EXISTS (SELECT 1 FROM document_versions WHERE document_id IN (v_doc, v_doc2)) THEN
        RETURN;  -- da seed
    END IF;

    -- v1: AI sinh ban nhap (actor_user_id = NULL, trigger_ref = PR #42)
    v_h1 := encode(sha256(convert_to(v_zero || v_c1 || 'AI' || '' || 'PR#42'
              || to_char(v_ts1 AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'UTF8')), 'hex');
    INSERT INTO document_versions (id, document_id, version_number, content_markdown, actor_role, actor_user_id,
                                   trigger_type, trigger_ref, grounding_evidence, confidence_score, prev_hash, current_hash, created_at)
    VALUES (v_ver1, v_doc, 1, v_c1, 'AI', NULL, 'PULL_REQUEST', 'PR#42',
            '{"filePath":"src/main/java/com/demo/UserService.java","codeEntity":"UserService.createUser","commitSha":"9fceb02","prNumber":42,"pullRequestUrl":"https://github.com/livingdocs-demo/payment-service/pull/42"}'::jsonb,
            0.870, v_zero, v_h1, v_ts1);

    -- v2: Developer sua, them bang tham so
    v_h2 := encode(sha256(convert_to(v_h1 || v_c2 || 'DEVELOPER' || v_dev::text || 'MANUAL'
              || to_char(v_ts2 AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'UTF8')), 'hex');
    INSERT INTO document_versions (document_id, version_number, content_markdown, diff_from_previous, actor_role, actor_user_id,
                                   trigger_type, trigger_ref, prev_hash, current_hash, created_at)
    VALUES (v_doc, 2, v_c2, '+| Tham so | Kieu | Mo ta |', 'DEVELOPER', v_dev, 'MANUAL', 'MANUAL', v_h1, v_h2, v_ts2);

    -- Tai lieu B v1
    v_h3 := encode(sha256(convert_to(v_zero || v_c3 || 'DEVELOPER' || v_dev::text || 'MANUAL'
              || to_char(v_ts3 AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'UTF8')), 'hex');
    INSERT INTO document_versions (document_id, version_number, content_markdown, actor_role, actor_user_id,
                                   trigger_type, trigger_ref, prev_hash, current_hash, created_at)
    VALUES (v_doc2, 1, v_c3, 'DEVELOPER', v_dev, 'MANUAL', 'MANUAL', v_zero, v_h3, v_ts3);
END
$$;

INSERT INTO doc_code_links (document_id, code_entity_id) VALUES
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1'),
 ('dddddddd-dddd-4ddd-8ddd-ddddddddddd2','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2')
ON CONFLICT DO NOTHING;

INSERT INTO drift_alerts (id, repository_id, document_id, pr_number, commit_sha, drift_type, severity, confidence_score, explanation, grounding_evidence, suggested_patch) VALUES
 ('ffffffff-ffff-4fff-8fff-ffffffffffff','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd',43,'a1b2c3d',
  'SIGNATURE','HIGH',0.910,'Ham createUser them tham so role nhung tai lieu chua mo ta.',
  '{"filePath":"src/main/java/com/demo/UserService.java","codeEntity":"UserService.createUser","commitSha":"a1b2c3d","prNumber":43}'::jsonb,
  '+| role | string | Vai tro cua nguoi dung |')
ON CONFLICT (id) DO NOTHING;
