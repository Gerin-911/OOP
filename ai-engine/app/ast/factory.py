from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from app.ast.base import BaseASTParser
from app.ast.java_parser import JavaASTParser
from app.ast.javascript_parser import JavaScriptASTParser
from app.ast.python_parser import PythonASTParser
from app.ast.typescript_parser import TSXASTParser, TypeScriptASTParser
from app.schemas.ast import ASTParseResponse, LanguageName

_EXTENSION_TO_LANGUAGE: dict[str, LanguageName] = {
    ".java": "java",
    ".py": "python",
    ".ts": "typescript",
    ".mts": "typescript",
    ".cts": "typescript",
    ".tsx": "tsx",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
}

_LANGUAGE_ALIASES: dict[str, LanguageName] = {
    "java": "java",
    "python": "python",
    "py": "python",
    "typescript": "typescript",
    "ts": "typescript",
    "tsx": "tsx",
    "javascript": "javascript",
    "js": "javascript",
    "jsx": "javascript",
    "mjs": "javascript",
    "cjs": "javascript",
}


def detect_language(
    *,
    language: str | None = None,
    file_path: str | None = None,
) -> LanguageName:
    """Resolve the target language from explicit name or file extension."""
    if language:
        normalized = language.strip().lower()
        if normalized in _LANGUAGE_ALIASES:
            return _LANGUAGE_ALIASES[normalized]
        raise ValueError(
            f"Unsupported language {language!r}. "
            "Supported languages: java, python, typescript, tsx, javascript."
        )

    if file_path:
        suffix = Path(file_path).suffix.lower()
        if suffix in _EXTENSION_TO_LANGUAGE:
            return _EXTENSION_TO_LANGUAGE[suffix]
        raise ValueError(
            f"Cannot detect supported language from file_path {file_path!r}. "
            "Expected .java, .py, .ts, .tsx, .js, or .jsx extension."
        )

    raise ValueError(
        "Either 'language' ('java' | 'python' | 'typescript' | 'tsx' | 'javascript') "
        "or 'file_path' must be provided."
    )


@lru_cache(maxsize=5)
def get_parser(language: LanguageName) -> BaseASTParser:
    """Return a cached CPU-only AST parser instance for the given language."""
    if language == "java":
        return JavaASTParser()
    if language == "python":
        return PythonASTParser()
    if language == "typescript":
        return TypeScriptASTParser()
    if language == "tsx":
        return TSXASTParser()
    if language == "javascript":
        return JavaScriptASTParser()
    raise ValueError(
        f"Unsupported language {language!r}. "
        "Supported languages: java, python, typescript, tsx, javascript."
    )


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
