from app.ast.python_parser import PythonASTParser

PYTHON_STRUCTURE_SOURCE = """
from dataclasses import dataclass

@dataclass
class RepoInfo:
    name: str
    default_branch: str = "main"

    class NestedMeta:
        def label(self) -> str:
            return "meta"

    async def sync(self, force: bool = False) -> bool:
        return force

def compute_score(items: list[str]) -> float:
    return float(len(items))

async def fetch_remote(url: str) -> bytes:
    def inner_helper() -> int:
        return 1
    return url.encode("utf-8") + str(inner_helper()).encode("utf-8")
"""


def test_python_extracts_classes_nested_methods_and_functions() -> None:
    result = PythonASTParser().parse(PYTHON_STRUCTURE_SOURCE, file_path="repo.py")

    assert result.language == "python"
    assert result.has_syntax_errors is False

    assert [(c.qualified_name, c.parent_name) for c in result.classes] == [
        ("RepoInfo", None),
        ("RepoInfo.NestedMeta", "RepoInfo"),
    ]
    assert result.classes[0].decorators == ["@dataclass"]

    by_qname = {m.qualified_name: m for m in result.methods}
    assert set(by_qname) == {
        "RepoInfo.NestedMeta.label",
        "RepoInfo.sync",
        "compute_score",
        "fetch_remote",
    }
    assert by_qname["RepoInfo.NestedMeta.label"].kind == "method"
    assert by_qname["RepoInfo.sync"].kind == "method"
    assert by_qname["RepoInfo.sync"].is_async is True
    assert by_qname["RepoInfo.sync"].return_type == "bool"
    assert by_qname["compute_score"].kind == "function"
    assert by_qname["compute_score"].is_async is False
    assert by_qname["fetch_remote"].kind == "function"
    assert by_qname["fetch_remote"].is_async is True
    assert "inner_helper" not in by_qname
