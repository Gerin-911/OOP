from __future__ import annotations

import re
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar, Token

# PostgreSQL identifiers are limited to 63 bytes. Allowing lowercase letters, digits,
# underscores, and hyphens supports both `tenant_acme` and `tenant_<uuid>` while blocking
# quotes, semicolons, whitespace, dots, and SQL comment tokens.
TENANT_SCHEMA_PATTERN = re.compile(r"^[a-z][a-z0-9_-]{0,62}$")

_current_tenant_schema: ContextVar[str | None] = ContextVar(
    "current_tenant_schema",
    default=None,
)


def validate_tenant_schema(schema: str) -> str:
    """Validate and return a safe PostgreSQL tenant schema identifier."""
    if not isinstance(schema, str):
        raise ValueError("tenant_schema must be a string")

    candidate = schema.strip()
    if not TENANT_SCHEMA_PATTERN.fullmatch(candidate):
        raise ValueError(
            f"Invalid tenant schema identifier: {schema!r}. "
            "Expected lowercase alphanumeric identifier (with '_' or '-'), max 63 chars."
        )
    return candidate


def quote_identifier(identifier: str) -> str:
    """Safely double-quote an already validated PostgreSQL identifier."""
    validated = validate_tenant_schema(identifier)
    return f'"{validated}"'


def get_current_tenant_schema() -> str | None:
    """Return the active tenant schema for the current async task, if set."""
    return _current_tenant_schema.get()


def set_current_tenant_schema(schema: str) -> Token[str | None]:
    """Set the active tenant schema in ContextVar and return its reset token."""
    validated = validate_tenant_schema(schema)
    return _current_tenant_schema.set(validated)


def reset_current_tenant_schema(token: Token[str | None]) -> None:
    """Restore the previous tenant schema ContextVar state."""
    _current_tenant_schema.reset(token)


@contextmanager
def tenant_context(schema: str) -> Iterator[str]:
    """Scope the current asyncio task/context to a specific tenant schema."""
    validated = validate_tenant_schema(schema)
    token = _current_tenant_schema.set(validated)
    try:
        yield validated
    finally:
        _current_tenant_schema.reset(token)
