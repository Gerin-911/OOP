from unittest.mock import MagicMock

import pytest

from app.db.session import (
    TenantAwareSession,
    build_search_path_sql,
)
from app.db.tenant import (
    get_current_tenant_schema,
    tenant_context,
    validate_tenant_schema,
)


def test_validate_tenant_schema_accepts_valid_identifiers() -> None:
    assert validate_tenant_schema("tenant_acme") == "tenant_acme"
    assert validate_tenant_schema("tenant_550e8400-e29b-41d4-a716-446655440000") == (
        "tenant_550e8400-e29b-41d4-a716-446655440000"
    )
    assert validate_tenant_schema("public") == "public"


@pytest.mark.parametrize(
    "bad_schema",
    [
        "",
        "tenant_acme; DROP TABLE users;--",
        'tenant"evil',
        "public.users",
        "TenantUpper",
        "123invalid",
        "a" * 64,
    ],
)
def test_validate_tenant_schema_rejects_unsafe_identifiers(bad_schema: str) -> None:
    with pytest.raises(ValueError):
        validate_tenant_schema(bad_schema)


def test_build_search_path_sql() -> None:
    assert build_search_path_sql("tenant_acme") == 'SET LOCAL search_path TO "tenant_acme", public'
    assert build_search_path_sql("public") == 'SET LOCAL search_path TO "public"'


def test_tenant_context_restores_previous_value() -> None:
    assert get_current_tenant_schema() is None
    with tenant_context("tenant_one"):
        assert get_current_tenant_schema() == "tenant_one"
        with tenant_context("tenant_two"):
            assert get_current_tenant_schema() == "tenant_two"
        assert get_current_tenant_schema() == "tenant_one"
    assert get_current_tenant_schema() is None


def test_after_begin_listener_emits_set_local_search_path() -> None:
    session = TenantAwareSession()
    connection = MagicMock()
    connection.dialect.name = "postgresql"

    with tenant_context("tenant_beta"):
        session.dispatch.after_begin(session, MagicMock(), connection)

    connection.exec_driver_sql.assert_called_once_with(
        'SET LOCAL search_path TO "tenant_beta", public'
    )
