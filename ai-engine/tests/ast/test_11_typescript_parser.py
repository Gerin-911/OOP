import httpx
import pytest

from app.ast.factory import detect_language, parse_source
from app.ast.typescript_parser import TSXASTParser, TypeScriptASTParser
from app.core.config import Settings
from app.main import create_app

TS_MODULE_SOURCE = """
// export class FakeLineComment {}
/* export interface FakeBlockComment { id: string; } */
const FAKE_TEXT = "export function fakeInString() {} app.get('/fake', handler);";

export interface UserDto {
    id: string;
    email: string;
}

export class UserService {
    constructor(private readonly baseUrl: string) {}

    async fetchUser(id: string): Promise<UserDto> {
        return { id, email: "a@example.com" };
    }
}

export const formatEmail = (raw: string): string => raw.trim().toLowerCase();

export async function loadAll(): Promise<UserDto[]> {
    return [];
}

const router = express.Router();
router.get("/users/:id", getUser);
router.post("/users", authMiddleware, createUser);
app.use("/api/v1", router);
app.delete("/health-check", (req, res) => res.sendStatus(200));
"""

NEXT_APP_ROUTE_SOURCE = """
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
    return NextResponse.json({ ok: true });
}

export async function POST(req: NextRequest) {
    return NextResponse.json({ created: true });
}
"""

TSX_COMPONENTS_SOURCE = """
const API_URL = "https://example.com";

interface CardProps {
    title: string;
}

function formatLabel(title: string): string {
    return title.toUpperCase();
}

export function UserCard({ title }: CardProps) {
    return <div className="card">{formatLabel(title)}</div>;
}

export const Badge: React.FC<CardProps> = ({ title }) => <span>{title}</span>;

export const MemoPanel = React.memo(({ title }: CardProps) => (
    <section>
        <h2>{title}</h2>
    </section>
));
"""


def test_detect_typescript_and_tsx_extensions() -> None:
    assert detect_language(language="typescript") == "typescript"
    assert detect_language(language="ts") == "typescript"
    assert detect_language(language="tsx") == "tsx"
    assert detect_language(file_path="src/server/users.ts") == "typescript"
    assert detect_language(file_path="src/components/Card.tsx") == "tsx"


def test_typescript_extracts_classes_interfaces_functions_express_routes() -> None:
    result = TypeScriptASTParser().parse(TS_MODULE_SOURCE, file_path="src/users.ts")

    assert result.language == "typescript"
    assert result.has_syntax_errors is False
    assert result.device == "cpu"
    assert result.vram_mb == 0.0

    by_class = {c.name: c for c in result.classes}
    assert set(by_class) == {"UserDto", "UserService"}
    assert by_class["UserDto"].kind == "interface"
    assert by_class["UserService"].kind == "class"

    method_qnames = {m.qualified_name for m in result.methods}
    assert method_qnames == {
        "UserService.constructor",
        "UserService.fetchUser",
        "formatEmail",
        "loadAll",
    }

    routes = [(ep.http_method, ep.path) for ep in result.endpoints]
    assert routes == [
        ("GET", "/api/v1/users/:id"),
        ("POST", "/api/v1/users"),
        ("DELETE", "/health-check"),
    ]
    assert all(len(e.signature_hash) == 64 and len(e.body_hash) == 64 for e in result.entities)


def test_typescript_extracts_nextjs_app_router_endpoints() -> None:
    result = parse_source(
        NEXT_APP_ROUTE_SOURCE,
        file_path="src/app/(dashboard)/api/v1/users/[id]/route.ts",
    )
    routes = [(ep.http_method, ep.path, ep.is_async) for ep in result.endpoints]
    assert routes == [
        ("GET", "/api/v1/users/[id]", True),
        ("POST", "/api/v1/users/[id]", True),
    ]


def test_tsx_extracts_react_components_and_ignores_helpers() -> None:
    result = TSXASTParser().parse(TSX_COMPONENTS_SOURCE, file_path="UserCard.tsx")

    assert result.language == "tsx"
    assert [c.name for c in result.classes] == ["CardProps"]
    assert [m.name for m in result.methods] == ["formatLabel"]
    assert [comp.name for comp in result.components] == ["UserCard", "Badge", "MemoPanel"]
    assert all(comp.kind == "component" for comp in result.components)


def test_typescript_hashes_ignore_comments_and_track_code_changes() -> None:
    parser = TypeScriptASTParser()
    base = "export interface Item { id: string; }"
    with_comment = "export interface Item {\n  // doc comment\n  id: string;\n}"
    changed_body = "export interface Item { id: number; }"

    r_base = parser.parse(base).classes[0]
    r_comment = parser.parse(with_comment).classes[0]
    r_changed = parser.parse(changed_body).classes[0]

    assert r_base.signature_hash == r_comment.signature_hash
    assert r_base.body_hash == r_comment.body_hash
    assert r_base.body_hash != r_changed.body_hash


@pytest.mark.asyncio
async def test_post_internal_ast_parse_accepts_tsx() -> None:
    app = create_app(settings=Settings(kafka_enable_worker=False))
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/internal/ast/parse",
            json={
                "file_path": "Button.tsx",
                "source_code": (
                    "export interface ButtonProps { label: string; }\n"
                    "export const Button = ({ label }: ButtonProps) => <button>{label}</button>;"
                ),
            },
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == "tsx"
    assert data["classes"][0]["name"] == "ButtonProps"
    assert data["components"][0]["name"] == "Button"
