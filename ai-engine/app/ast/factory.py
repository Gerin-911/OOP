from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from app.ast.base import BaseASTParser
from app.ast.java_parser import JavaASTParser
from app.ast.python_parser import PythonASTParser
from app.schemas.ast import ASTParseResponse, LanguageName

_EXTENSION_TO_LANGUAGE: dict[str, LanguageName] = {
    ".java": "java",
    ".py": "python",
}


def detect_language(
    *,
    language: str | None = None,
    file_path: str | None = None,
) -> LanguageName:
    """Resolve the target language from explicit name or file extension."""
    if language:
        normalized = language.strip().lower()
        if normalized in {"java", "python"}:
            return normalized  # type: ignore[return-value]
        raise ValueError(
            f"Unsupported language {language!r}. Supported languages: java, python."
        )

    if file_path:
        suffix = Path(file_path).suffix.lower()
        if suffix in _EXTENSION_TO_LANGUAGE:
            return _EXTENSION_TO_LANGUAGE[suffix]
        raise ValueError(
            f"Cannot detect supported language from file_path {file_path!r}. "
            "Expected .java or .py extension."
        )

    raise ValueError("Either 'language' ('java' | 'python') or 'file_path' must be provided.")


@lru_cache(maxsize=2)
def get_parser(language: LanguageName) -> BaseASTParser:
    """Return a cached CPU-only AST parser instance for the given language."""
    if language == "java":
        return JavaASTParser()
    if language == "python":
        return PythonASTParser()
    raise ValueError(f"Unsupported language {language!r}. Supported languages: java, python.")


def parse_source(
    source_code: str,
    *,
    language: str | None = None,
    file_path: str | None = None,
) -> ASTParseResponse:
    """Detect language and parse Java or Python source code using tree-sitter."""
    resolved = detect_language(language=language, file_path=file_path)
    parser = get_parser(resolved)
    return parser.parse(source_code, file_path=file_path)
