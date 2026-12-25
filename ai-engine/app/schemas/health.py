from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class ComponentHealth(BaseModel):
    """Health details of an individual dependency or background worker."""

    status: Literal["up", "down", "degraded", "disabled"]
    details: dict[str, Any] = Field(default_factory=dict)


class HealthResponse(BaseModel):
    """Response payload for GET /health and GET /health/ready."""

    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    memory_rss_mb: float | None = None
    components: dict[str, ComponentHealth]
