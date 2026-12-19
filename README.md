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
