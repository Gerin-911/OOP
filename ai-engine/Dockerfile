# Stage 1: Install Python dependencies into an isolated virtual environment
FROM python:3.12-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONDONTWRITEBYTECODE=1

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

WORKDIR /build
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Stage 2: Minimal runtime image optimized for <= 1.5GB RAM
FROM python:3.12-slim AS runtime

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONOPTIMIZE=1 \
    MALLOC_ARENA_MAX=2 \
    EMBEDDING_CACHE_DIR=/app/.cache/fastembed \
    HF_HOME=/app/.cache/huggingface \
    HOST=0.0.0.0 \
    PORT=8000

RUN groupadd --system appgroup \
    && useradd --system --gid appgroup --home-dir /app --no-create-home appuser

WORKDIR /app

COPY --from=builder /opt/venv /opt/venv
COPY --chown=appuser:appgroup app ./app
RUN mkdir -p /app/.cache/fastembed /app/.cache/huggingface \
    && chown -R appuser:appgroup /app/.cache

USER appuser

EXPOSE 8000

# Stdlib healthcheck avoids installing curl/wget and keeps runtime image minimal
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)"]

# Single worker avoids duplicating the in-process aiokafka consumer and keeps RSS low
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--timeout-keep-alive", "30", "--no-server-header"]
