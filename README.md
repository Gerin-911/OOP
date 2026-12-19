# LivingDocs

AI-Assisted Self-Updating Document System for Engineering Teams.

## Khởi chạy nhanh

1. Tạo tệp biến môi trường từ mẫu:
   `cp .env.example .env`
2. Khởi động hạ tầng lõi (PostgreSQL + pgvector, Redis, Apache Kafka KRaft):
   `docker compose up -d`
3. Kiểm tra trạng thái container và mức RAM:
   `docker compose ps`
   `docker stats --no-stream`
4. Chạy theo profile (khi đã có `Dockerfile` ở `ai-engine` và `backend-services/api-gateway`):
   `docker compose --profile core up -d --build`
   Các profile hỗ trợ: `core`, `ai`, `backend`, `all`.
5. Dừng hệ thống:
   `docker compose down`

## Cấu trúc thư mục
- `backend-services/`: các dịch vụ Spring Boot (`api-gateway`, `identity`, `git-integration`, `doc-workflow`, `notification`)
- `ai-engine/`: dịch vụ Python FastAPI (Tree-sitter AST, RAG pgvector, FreeLLMRouter)
- `clients/`: Web (Next.js) và Mobile Companion (Expo)
- `infra/`: cấu hình hạ tầng, `init-db.sql`, và các tệp môi trường/compose bổ sung
- `docs/`: tài liệu thiết kế, UML, OpenAPI
- `CODEOWNERS`: phân quyền phụ trách thư mục cho các thành viên nhóm

## API Gateway (LD-102)

Điểm truy cập duy nhất cho Web (Next.js) và Mobile (Expo) tại `backend-services/api-gateway` (cổng `8080`, container `livingdocs-api-gateway`), chạy trên **Spring Boot 3.5.15**, **Spring Cloud 2025.0.3** (`spring-cloud-starter-gateway-server-webflux`), **Java 21** và **JJWT 0.13.0**.

### Định tuyến mẫu (Routes)

| Path Pattern | Dịch vụ đích (mặc định) | Xác thực JWT |
| --- | --- | --- |
| `/api/v1/auth/**` | `http://identity-service:8081` | Public |
| `/api/v1/webhooks/**` | `http://git-integration-service:8082` | Public |
| `/api/v1/workspaces/**` | `http://workspace-service:8083` | Bắt buộc |
| `/actuator/health`, `/actuator/health/**` | Nội bộ Gateway | Public |

### Xác thực JWT & CORS

- **`JwtAuthGlobalFilter`**:
  - Bỏ qua kiểm tra JWT đối với request `OPTIONS` để đảm bảo CORS preflight hoạt động.
  - Xóa các header nội bộ (`X-User-ID`, `X-Tenant-ID`, `X-User-Role`) do client gửi lên trên **mọi route** (cả public lẫn bảo mật) để chống giả mạo.
  - Với route bảo mật, xác thực chữ ký HS256 và bắt buộc đủ 3 claim `user_id`, `workspace_id`, `role`; thiếu hoặc sai token trả về `401 Unauthorized` (JSON).
  - Sau khi xác thực thành công, tiêm `X-User-ID`, `X-Tenant-ID`, `X-User-Role` trước khi chuyển tiếp tới service đích.
- **CORS**: cấu hình qua `allowedOriginPatterns` cho `http://localhost:3000` (Next.js) và các địa chỉ dev (`http://localhost:*`, `http://127.0.0.1:*`, `http://192.168.*:*`, `http://10.*.*.*:*`), bật `allowCredentials: true`, mở header `Authorization`.

### Biến môi trường

Cấu hình trong `.env` tại thư mục gốc (xem `.env.example`, **không commit `.env`**):

| Biến | Mặc định | Ghi chú |
| --- | --- | --- |
| `JWT_SECRET` | Giá trị dev cục bộ | Tối thiểu 32 byte cho HS256; phải thay secret thật ở staging/prod |
| `SERVER_PORT` | `8080` | Cổng lắng nghe của Gateway |
| `IDENTITY_SERVICE_HOST` / `IDENTITY_SERVICE_PORT` | `identity-service` / `8081` | Route `/api/v1/auth/**` |
| `GIT_INTEGRATION_SERVICE_HOST` / `GIT_INTEGRATION_SERVICE_PORT` | `git-integration-service` / `8082` | Route `/api/v1/webhooks/**` |
| `WORKSPACE_SERVICE_HOST` / `WORKSPACE_SERVICE_PORT` | `workspace-service` / `8083` | Route `/api/v1/workspaces/**` |

### Chạy bằng Docker Compose (từ thư mục gốc)

Dùng file `docker-compose.yml` ở gốc monorepo (đồng bộ cùng `kafka`, `postgres`, `redis` và các profile `core`, `ai`, `backend`, `all`):

```bash
docker compose --env-file .env --profile core up -d --no-deps --build api-gateway
curl -i http://localhost:8080/actuator/health
```

### Kiểm tra nhanh & giới hạn tài nguyên

- Không có JWT hoặc JWT không hợp lệ vào `/api/v1/workspaces/**` → trả `401 Unauthorized`.
- CORS preflight (`OPTIONS` với `Origin: http://localhost:3000`) → trả `200 OK` kèm `Access-Control-Allow-Origin: http://localhost:3000`.
- JWT hợp lệ → chuyển tiếp kèm `X-User-ID`, `X-Tenant-ID`, `X-User-Role` đã ghi đè từ token.
- Dockerfile multi-stage (`eclipse-temurin:21-jre-alpine`, user non-root, SerialGC) chạy trong giới hạn **384 MiB RAM** / `0.50` CPU (`JAVA_OPTS`: `MaxRAMPercentage=40.0`, `MaxMetaspaceSize=112m`, `MaxDirectMemorySize=48m`). Mức đo thực tế sau khi khởi động: `181.2MiB / 384MiB` (`OOMKilled=false`, `Restarts=0`).

```bash
docker stats --no-stream livingdocs-api-gateway
docker inspect livingdocs-api-gateway --format 'OOMKilled={{.State.OOMKilled}} Restarts={{.RestartCount}}'
```
