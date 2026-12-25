from app.ast.python_parser import PythonASTParser

FASTAPI_SOURCE = """
from fastapi import APIRouter, FastAPI

app = FastAPI()
router = APIRouter(prefix="/api/v1/docs")

@app.get("/health")
async def health():
    return {"status": "ok"}

@router.post(path="/generate")
async def generate_doc(payload: dict) -> dict:
    return payload

@router.api_route("/items/{item_id}", methods=["GET", "DELETE"])
def item_handler(item_id: str):
    return {"id": item_id}
"""

FLASK_SOURCE = """
from flask import Blueprint

bp = Blueprint("drift", __name__, url_prefix="/webhooks")

@bp.route("/github", methods=("POST",))
def github_hook():
    return "ok"

@bp.route("/status")
def status_hook():
    return "alive"
"""


def test_python_extracts_fastapi_endpoints_with_prefix() -> None:
    result = PythonASTParser().parse(FASTAPI_SOURCE)
    routes = [(ep.http_method, ep.path, ep.name, ep.is_async) for ep in result.endpoints]

    assert routes == [
        ("GET", "/health", "health", True),
        ("POST", "/api/v1/docs/generate", "generate_doc", True),
        ("GET", "/api/v1/docs/items/{item_id}", "item_handler", False),
        ("DELETE", "/api/v1/docs/items/{item_id}", "item_handler", False),
    ]


def test_python_extracts_flask_blueprint_endpoints() -> None:
    result = PythonASTParser().parse(FLASK_SOURCE)
    routes = [(ep.http_method, ep.path, ep.name) for ep in result.endpoints]

    assert routes == [
        ("POST", "/webhooks/github", "github_hook"),
        ("GET", "/webhooks/status", "status_hook"),
    ]
