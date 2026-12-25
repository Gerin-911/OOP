import httpx
import pytest

from app.core.config import Settings
from app.main import create_app


def _make_test_app():
    return create_app(settings=Settings(kafka_enable_worker=False))


@pytest.mark.asyncio
async def test_post_internal_ast_parse_java_and_python() -> None:
    app = _make_test_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        java_resp = await client.post(
            "/internal/ast/parse",
            json={
                "file_path": "UserController.java",
                "source_code": (
                    '@RestController @RequestMapping("/users") '
                    "public class UserController { "
                    '@GetMapping("/{id}") public String getUser(String id) { return id; } }'
                ),
            },
        )
        py_resp = await client.post(
            "/internal/ast/parse",
            json={
                "language": "python",
                "source_code": (
                    "class Service:\n"
                    "    def run(self) -> int:\n"
                    "        return 1\n"
                ),
            },
        )

    assert java_resp.status_code == 200
    jdata = java_resp.json()
    assert jdata["language"] == "java"
    assert jdata["device"] == "cpu"
    assert jdata["vram_mb"] == 0.0
    assert jdata["classes"][0]["name"] == "UserController"
    assert jdata["methods"][0]["name"] == "getUser"
    assert jdata["endpoints"][0]["http_method"] == "GET"
    assert jdata["endpoints"][0]["path"] == "/users/{id}"
    assert len(jdata["endpoints"][0]["signature_hash"]) == 64
    assert len(jdata["endpoints"][0]["body_hash"]) == 64

    assert py_resp.status_code == 200
    pdata = py_resp.json()
    assert pdata["language"] == "python"
    assert pdata["classes"][0]["name"] == "Service"
    assert pdata["methods"][0]["qualified_name"] == "Service.run"


@pytest.mark.asyncio
async def test_post_internal_ast_parse_rejects_unknown_language() -> None:
    app = _make_test_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        missing_lang = await client.post(
            "/internal/ast/parse",
            json={"source_code": "print('hi')"},
        )
        bad_ext = await client.post(
            "/internal/ast/parse",
            json={"file_path": "index.js", "source_code": "function a() {}"},
        )

    assert missing_lang.status_code == 422
    assert bad_ext.status_code == 422
