# LivingDocs AI Engine — Setup Guide

## 1. Overview

LivingDocs AI Engine is a Python FastAPI service responsible for AI-related processing.

Current runtime configuration:

- Python: 3.12
- Framework: FastAPI
- ASGI server: Uvicorn
- Container port: 8000
- LLM providers: GitHub Models, Groq, Gemini, and Ollama
- Local Ollama model: `qwen2.5-coder:3b`

The service depends on PostgreSQL with pgvector, Redis, and Kafka.

## 2. Prerequisites

Install or prepare:

- Docker Desktop with Docker Compose.
- Git.
- Ollama for local LLM inference.
- The `qwen2.5-coder:3b` model.

Verify Docker:

```powershell
docker --version
docker compose version
```

Verify Ollama:

```powershell
ollama --version
ollama list
```

If the model is not installed:

```powershell
ollama pull qwen2.5-coder:3b
```

## 3. Environment Configuration

Run commands from the repository root.

Create the root `.env` file from the provided template:

```powershell
Copy-Item .env.example .env
```

The root `.env` file is used by Docker Compose to configure AI Engine.

Do not commit `.env` or share real API keys in Git.

### LLM provider variables

Configure the following variables in the root `.env` file:

| Variable | Purpose |
| --- | --- |
| `GITHUB_MODELS_TOKENS` | GitHub Models credentials |
| `GROQ_API_KEYS` | Groq credentials |
| `GEMINI_API_KEYS` | Gemini credentials |
| `OLLAMA_BASE_URL` | Ollama API endpoint |
| `OLLAMA_MODEL` | Ollama model name |

Default Ollama configuration:

```env
OLLAMA_BASE_URL=http://host.docker.internal:11434/v1
OLLAMA_MODEL=qwen2.5-coder:3b
```

The API key variables are declared in the AI Engine settings. The expected
format for multiple keys must follow the router implementation or the team's
confirmed convention. Do not assume a delimiter without verification.

Keep credentials private and use your local `.env` file.

## 4. Start Ollama on Windows

The AI Engine container connects to Ollama running on the Windows host.

In a separate PowerShell terminal:

```powershell
$env:OLLAMA_HOST = "0.0.0.0:11434"
ollama serve
```

Keep this terminal running while using the AI Engine.

Verify the model:

```powershell
ollama list
```

## 5. Start AI Engine with Docker Compose

Run from the repository root.

Start AI Engine and its required dependencies:

```powershell
docker compose --profile ai up -d --build ai-engine
```

The AI Engine uses the root `.env` file through the `env_file` configuration
in `docker-compose.yml`.

The `ai` profile also enables `api-gateway`. When targeting `ai-engine`
explicitly, Docker Compose starts the required dependencies.

Check running services:

```powershell
docker compose --profile ai ps
```

Check AI Engine logs:

```powershell
docker compose logs -f ai-engine
```

## 6. Health Checks

AI Engine exposes two health endpoints.

| Endpoint | Description |
| --- | --- |
| `GET /health` | Returns service and dependency health information |
| `GET /health/ready` | Strict readiness check |

Check service health:

```powershell
Invoke-RestMethod http://localhost:8000/health
```

Check readiness:

```powershell
Invoke-WebRequest http://localhost:8000/health/ready
```

A readiness response with HTTP `200` indicates that the required dependencies
are ready. HTTP `503` indicates degraded readiness.

The health report checks:

- PostgreSQL and pgvector
- Redis
- Kafka

## 7. Resource Monitoring

The AI Engine Docker Compose service has a configured memory limit of 1.5 GB.

Check container resource usage:

```powershell
docker stats --no-stream livingdocs-ai-engine
```

For Ollama GPU memory monitoring on a supported NVIDIA system:

```powershell
nvidia-smi
```

## 8. Stop AI Engine

Stop the AI Engine container:

```powershell
docker compose stop ai-engine
```

Stop the Compose stack:

```powershell
docker compose down
```

## 9. Python Dependencies

The AI Engine dependencies are defined in:

`ai-engine/requirements.txt`

The runtime uses Python 3.12 and installs dependencies into an isolated
virtual environment inside the Docker image.

Main dependencies include:

- FastAPI and Uvicorn
- Pydantic and Pydantic Settings
- SQLAlchemy Async and asyncpg
- pgvector
- aiokafka
- Redis
- httpx
- Tree-sitter, Tree-sitter Java, and Tree-sitter Python

For dependency changes, update `ai-engine/requirements.txt` and rebuild
the Docker image.

## 10. Troubleshooting

### AI Engine cannot connect to Ollama

Verify that Ollama is running on the Windows host:

```powershell
ollama list
```

Verify the Ollama endpoint from a Docker container:

```powershell
docker run --rm curlimages/curl:latest `
  -sS http://host.docker.internal:11434/api/tags
```

Check that `OLLAMA_BASE_URL` in the root `.env` is:

```env
OLLAMA_BASE_URL=http://host.docker.internal:11434/v1
```

### AI Engine is unhealthy or not ready

Inspect logs:

```powershell
docker compose logs --tail 100 ai-engine
```

Check the required dependencies:

```powershell
docker compose ps
```

Verify that PostgreSQL, Redis, and Kafka are running.

### Environment changes are not applied

Recreate the AI Engine container:

```powershell
docker compose --profile ai up -d --build --force-recreate ai-engine
```

Verify that the root `.env` file exists and contains the required configuration.
