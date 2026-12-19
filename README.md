# LivingDocs

AI-Assisted Self-Updating Document System for Engineering Teams.

## Khởi chạy nhanh

1. Tạo tệp môi trường từ mẫu:
   `cp .env.example .env`
2. Khởi động hạ tầng lõi (PostgreSQL + pgvector, Redis, Apache Kafka KRaft):
   `docker compose up -d`
3. Chạy theo profile (khi đã có `Dockerfile` ở `ai-engine` và `backend-services/api-gateway`):
   `docker compose --profile core up -d --build`

## Cấu trúc thư mục chính
- `apps/` & `packages/`: ứng dụng và gói dùng chung (hoặc theo monorepo hiện hành)
- `backend-services/`: các dịch vụ Spring Boot (Gateway, Identity, Git Integration, Doc Workflow, Notification)
- `ai-engine/`: dịch vụ Python FastAPI (Tree-sitter AST, RAG pgvector, FreeLLMRouter)
- `clients/`: Web (Next.js) và Mobile Companion (Expo)
- `infra/`: cấu hình hạ tầng, migration DB và Compose bổ sung
- `docs/`: tài liệu thiết kế, UML, OpenAPI
- `CODEOWNERS`: phân quyền phụ trách thư mục cho 6 thành viên