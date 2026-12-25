"""Domain event processors invoked by the Kafka worker."""

from app.services.processors import AIEventProcessor

__all__ = ["AIEventProcessor"]
