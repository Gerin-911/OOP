# LivingDocs AI Engine

Dịch vụ Python **FastAPI** chạy song song với **aiokafka** background worker trong cùng một tiến trình asyncio, kết nối **PostgreSQL đa tenant (`pgvector`)** và **Redis**.

## Cấu trúc thư mục

```text
ai-engine/
├── app/
│   ├── api/routes/health.py       # GET /health (200 OK) và GET /health/ready (200/503)
│   ├── core/config.py             # Cấu hình Pydantic Settings, chuẩn hóa DATABASE_URL
│   ├── core/logging.py            # Cấu hình logging
│   ├── db/base.py                 # SQLAlchemy DeclarativeBase
│   ├── db/tenant.py               # Validate tên schema & ContextVar theo từng tenant
│   ├── db/session.py              # AsyncEngine (asyncpg), tự động SET LOCAL search_path
│   ├── schemas/events.py          # Model JSON cho 3 topic request & ai.analysis.results
│   ├── schemas/health.py          # Model phản hồi kiểm tra sức khỏe
│   ├── services/processors.py     # Handler xử lý drift, docgen, indexing theo tenant
│   ├── workers/kafka_producer.py  # AIOKafkaProducer gửi tới ai.analysis.results
│   ├── workers/kafka_consumer.py  # AIOKafkaConsumer lắng nghe 3 topic request + retry/backoff
│   └── main.py                    # FastAPI app factory & lifespan
├── tests/                         # Unit tests (pytest + pytest-asyncio)
├── Dockerfile                     # Multi-stage python:3.12-slim, tối ưu RAM <= 1.5GB
├── pyproject.toml
├── requirements.txt
└── requirements-dev.txt
```

## Cơ chế PostgreSQL đa tenant (`SET LOCAL search_path`)

- Tự động chuẩn hóa `DATABASE_URL` dạng `postgresql://` (trong `docker-compose.yml`) sang `postgresql+asyncpg://`.
- Validate chặt chẽ tên schema (`^[a-z][a-z0-9_-]{0,62}$`) để chống SQL injection trước khi quote identifier.
- Sử dụng `statement_cache_size=0` cho `asyncpg` để **tránh rò rỉ prepared statement giữa các tenant** khi tái sử dụng connection trong pool.
- Tự động chạy `SET LOCAL search_path TO "<tenant_schema>", public` thông qua SQLAlchemy `after_begin` hook mỗi khi mở transaction trong `tenant_context(...)` hoặc `async with tenant_session(schema):`. Luôn giữ `public` ở cuối `search_path` để truy cập extension `vector`, `uuid-ossp`, `pg_trgm`.

## Kafka Topics

| Hướng | Biến môi trường | Mặc định |
| --- | --- | --- |
| Consume | `KAFKA_TOPIC_DRIFT_REQUESTS` | `ai.drift.requests` |
| Consume | `KAFKA_TOPIC_DOCGEN_REQUESTS` | `ai.docgen.requests` |
| Consume | `KAFKA_TOPIC_INDEXING_REQUESTS` | `ai.indexing.requests` |
| Produce | `KAFKA_TOPIC_ANALYSIS_RESULTS` | `ai.analysis.results` |

### Ví dụ payload `ai.drift.requests`

Hỗ trợ cả `snake_case` và `camelCase`:

```json
{
  "job_id": "11111111-1111-1111-1111-111111111111",
  "tenant_schema": "tenant_acme",
  "pr_number": 42,
  "workspace_id": "22222222-2222-2222-2222-222222222222",
  "repo_id": "33333333-3333-3333-3333-333333333333",
  "repository": "livingdocs-demo/core-api",
  "base_branch": "main",
  "head_branch": "feat/update-auth"
}
```

## Khởi chạy bằng Docker Compose

Từ thư mục gốc repo (đảm bảo đã tạo `.env` từ `.env.example`):

```bash
cp .env.example .env
docker compose --profile ai up --build
```

Kiểm tra dịch vụ và mức RAM:

```bash
curl -i http://localhost:8000/health
curl -i http://localhost:8000/health/ready
docker stats --no-stream livingdocs-ai-engine
```

## Tối ưu bộ nhớ (<= 1.5GB RAM)

- Dockerfile multi-stage trên `python:3.12-slim`, chỉ copy `/opt/venv` vào runtime stage.
- User non-root (`appuser`), `PYTHONOPTIMIZE=1`, `MALLOC_ARENA_MAX=2` giảm phân mảnh bộ nhớ glibc.
- Chạy Uvicorn `--workers 1` để không nhân đôi Kafka consumer trong cùng container.
- Pool PostgreSQL gọn nhẹ (`DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=5`) và bộ dependencies tối giản.
- `HEALTHCHECK` dùng thư viện chuẩn Python (`urllib.request`), không cài thêm `curl`/`wget`.

## Chạy unit tests cục bộ

```bash
cd ai-engine
pip install -r requirements-dev.txt
pytest
```
