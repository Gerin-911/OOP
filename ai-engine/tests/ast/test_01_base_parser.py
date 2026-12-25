import pytest

from app.ast.base import BaseASTParser
from app.ast.factory import detect_language, get_parser
from app.ast.java_parser import JavaASTParser
from app.ast.python_parser import PythonASTParser


def test_base_ast_parser_is_abstract() -> None:
    with pytest.raises(TypeError):
        BaseASTParser()  # type: ignore[abstract]


def test_detect_language_from_name_and_extension() -> None:
    assert detect_language(language="Java") == "java"
    assert detect_language(language="python") == "python"
    assert detect_language(file_path="src/main/java/App.java") == "java"
    assert detect_language(file_path="app/main.py") == "python"


def test_detect_language_rejects_unsupported_or_missing() -> None:
    with pytest.raises(ValueError, match="Unsupported language"):
        detect_language(language="ruby")
    with pytest.raises(ValueError, match="Cannot detect"):
        detect_language(file_path="README.md")
    with pytest.raises(ValueError, match="Either 'language'"):
        detect_language()


def test_get_parser_returns_concrete_cpu_parsers() -> None:
    java_parser = get_parser("java")
    python_parser = get_parser("python")
    assert isinstance(java_parser, JavaASTParser)
    assert isinstance(python_parser, PythonASTParser)

    res = python_parser.parse("def ping() -> str:\n    return 'ok'\n")
    assert res.device == "cpu"
    assert res.vram_mb == 0.0
    assert res.has_syntax_errors is False
