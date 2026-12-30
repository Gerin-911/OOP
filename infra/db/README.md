# LD-106: SQL Migration (Flyway) cho public và tenant

## Cấu trúc
```
infra/init-db.sql                         # (đã có sẵn trong repo, không nộp lại)
infra/db/migration/public/V1__init_public_schema.sql    # 5 bảng toàn cục
infra/db/migration/tenant/V1__init_tenant_schema.sql    # 9 bảng nghiệp vụ + trigger search_vector
infra/db/seed/seed-dev-data.sql                 # 5 tài khoản 5 vai trò + dữ liệu mẫu cho tenant_ws_demo
```
Hai file đều tên `V1__` nên để ở hai thư mục riêng (hai lần chạy Flyway riêng). Nếu để chung một thư mục, Flyway báo trùng version.

## Chạy (Docker, ảnh pgvector/pgvector:pg16)
```bash
# 0) Postgres: mount infra/init-db.sql vào /docker-entrypoint-initdb.d/ (docker-compose của TV1, LD-101)

# 1) schema public
docker run --rm --network host -v "$PWD/infra/db/migration/public:/flyway/sql" flyway/flyway \
  -url=jdbc:postgresql://localhost:5432/livingdocs_db -user=livingdocs -password=livingdocs_secret \
  -schemas=public -locations=filesystem:/flyway/sql migrate

# 2) schema tenant (chạy lại lệnh này với mỗi tenant: tenant_template, tenant_ws_demo, ...)
T=tenant_ws_demo
docker run --rm --network host -v "$PWD/infra/db/migration/tenant:/flyway/sql" flyway/flyway \
  -url=jdbc:postgresql://localhost:5432/livingdocs_db -user=livingdocs -password=livingdocs_secret \
  -schemas=$T -defaultSchema=$T -placeholders.tenant_schema=$T \
  -locations=filesystem:/flyway/sql migrate

# 3) dữ liệu mẫu (chỉ môi trường dev)
psql -h localhost -U livingdocs -d livingdocs_db -f infra/db/seed/seed-dev-data.sql
```
Khi tạo Workspace mới, `identity-service` gọi Flyway (API Java) với cùng thư mục tenant, đổi placeholder `tenant_schema` thành tên schema mới. Tên schema phải khớp `^tenant_[a-z0-9_]{6,40}$` (bảng `workspaces` có CHECK chặn tên sai).

## Kiểm tra nhanh (tiêu chí nghiệm thu)
```sql
SET search_path TO tenant_ws_demo, public;
SELECT count(*) FROM information_schema.tables WHERE table_schema='tenant_ws_demo';   -- 9
SELECT title FROM documents WHERE search_vector @@ to_tsquery('simple','createuser'); -- UserService API Reference
```
Tài khoản mẫu: `dev@`, `staff@`, `manager@`, `techlead@`, `admin@livingdocs.local`, mật khẩu `LivingDocs@123`.

## Khác với DDL trong tài liệu thiết kế (cần báo nhóm)
| Thay đổi | Lý do |
|---|---|
| Thêm cột `documents.submitted_at` | TV6 cần lọc tài liệu theo thời gian nộp |
| Thêm CHECK `workspaces.schema_name ~ '^tenant_[a-z0-9_]{6,40}$'` | Quy tắc kiến trúc số 2, chống SQL Injection |
| Thêm vài index phụ (`status`, `repository_id`, `template_id`, `workspace_members.user_id`, ...) | Tăng tốc lọc danh sách |
| Bỏ `SET search_path TO tenant_template` cứng, dùng `${tenant_schema}` | Dùng lại một file cho mọi tenant |
| Hai hàm trigger có `SET search_path` riêng | Chạy đúng schema dù session đang ở schema khác |

## Đã chạy thử
Chạy trên PostgreSQL 16 (sạch): 5 bảng public, 9 bảng cho mỗi schema tenant, 2 trigger tìm kiếm hoạt động, Hash Chain tính lại khớp, sửa 1 ký tự thì chuỗi gãy, CHECK chặn trạng thái và tên schema sai.
**Chưa thử** `VECTOR(384)` và chỉ mục HNSW vì môi trường thử không có pgvector. Hai dòng đó giữ nguyên từ DDL của tài liệu, hãy chạy thử trên ảnh `pgvector/pgvector:pg16`.

## Lưu ý Hash Chain
Công thức trong seed: `SHA256(prev_hash + content_markdown + actor_role + actor_user_id + trigger_ref + timestamp)` với timestamp UTC dạng `YYYY-MM-DDTHH:MM:SSZ`, mục trống nối chuỗi rỗng. Code Java (hàm SHA-256 ở LD-108) phải dùng đúng định dạng này, nếu không `verify-chain` sẽ báo gãy chuỗi.
