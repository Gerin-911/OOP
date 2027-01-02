"""CPU-only tree-sitter AST parsers for Java, Python, TypeScript, TSX, and JavaScript."""

from app.ast.base import BaseASTParser
from app.ast.factory import detect_language, get_parser, parse_source
from app.ast.hashing import (
    compute_body_hash,
    compute_signature_hash,
    extract_code_without_comments,
    join_url_paths,
)
from app.ast.java_parser import JavaASTParser
from app.ast.javascript_parser import JavaScriptASTParser
from app.ast.python_parser import PythonASTParser
from app.ast.typescript_parser import TSXASTParser, TypeScriptASTParser

__all__ = [
    "BaseASTParser",
    "JavaASTParser",
    "JavaScriptASTParser",
    "PythonASTParser",
    "TSXASTParser",
    "TypeScriptASTParser",
    "compute_body_hash",
    "compute_signature_hash",
    "detect_language",
    "extract_code_without_comments",
    "get_parser",
    "join_url_paths",
    "parse_source",
]
