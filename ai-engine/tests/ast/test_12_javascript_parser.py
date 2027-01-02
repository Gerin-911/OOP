import httpx
import pytest

from app.ast.factory import detect_language, parse_source
from app.ast.javascript_parser import JavaScriptASTParser
from app.core.config import Settings
from app.main import create_app

JS_MODULE_SOURCE = """
// export class FakeLineComment {}
/* export function fakeBlockComment() {} */
const FAKE = "app.get('/fake', handler);";

export class OrderService {
    constructor(client) {
        this.client = client;
    }

    async fetchOrder(id) {
        return this.client.get(id);
    }
}

export const formatCurrency = (amount) => `$${amount}`;

export function HeaderCard({ title }) {
    return <header className="hdr">{title}</header>;
}

const router = express.Router();
router.get("/orders/:id", getOrder);
router.post("/orders", createOrder);
app.use("/api/v2", router);
"""

NEXT_JS_ROUTE_SOURCE = """
export async function GET(req) {
    return Response.json({ items: [] });
}
"""


def test_detect_javascript_and_jsx_extensions() -> None:
    assert detect_language(language="javascript") == "javascript"
    assert detect_language(language="js") == "javascript"
    assert detect_language(language="jsx") == "javascript"
    assert detect_language(file_path="src/server/orders.js") == "javascript"
    assert detect_language(file_path="src/components/HeaderCard.jsx") == "javascript"
    assert detect_language(file_path="scripts/run.mjs") == "javascript"
    assert detect_language(file_path="config/db.cjs") == "javascript"


def test_javascript_extracts_classes_functions_components_and_express_routes() -> None:
    result = JavaScriptASTParser().parse(JS_MODULE_SOURCE, file_path="src/orders.jsx")

    assert result.language == "javascript"
    assert result.has_syntax_errors is False
    assert result.device == "cpu"
    assert result.vram_mb == 0.0

    assert [c.name for c in result.classes] == ["OrderService"]
    assert {m.qualified_name for m in result.methods} == {
        "OrderService.constructor",
        "OrderService.fetchOrder",
        "formatCurrency",
    }
    assert [comp.name for comp in result.components] == ["HeaderCard"]
    assert [(ep.http_method, ep.path) for ep in result.endpoints] == [
        ("GET", "/api/v2/orders/:id"),
        ("POST", "/api/v2/orders"),
    ]
    assert all(len(e.signature_hash) == 64 and len(e.body_hash) == 64 for e in result.entities)


def test_javascript_extracts_nextjs_app_router_route_js() -> None:
    result = parse_source(NEXT_JS_ROUTE_SOURCE, file_path="src/app/api/orders/route.js")
    assert [(ep.http_method, ep.path, ep.is_async) for ep in result.endpoints] == [
        ("GET", "/api/orders", True),
    ]


@pytest.mark.asyncio
async def test_post_internal_ast_parse_accepts_js_and_jsx() -> None:
    app = create_app(settings=Settings(kafka_enable_worker=False))
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        js_resp = await client.post(
            "/internal/ast/parse",
            json={
                "file_path": "index.js",
                "source_code": "export function ping(x) { return x; }",
            },
        )
        jsx_resp = await client.post(
            "/internal/ast/parse",
            json={
                "file_path": "Badge.jsx",
                "source_code": "export const Badge = ({ text }) => <span>{text}</span>;",
            },
        )

    assert js_resp.status_code == 200
    assert js_resp.json()["language"] == "javascript"
    assert js_resp.json()["methods"][0]["name"] == "ping"

    assert jsx_resp.status_code == 200
    assert jsx_resp.json()["language"] == "javascript"
    assert jsx_resp.json()["components"][0]["name"] == "Badge"
