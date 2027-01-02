from __future__ import annotations

import tree_sitter_javascript
from tree_sitter import Language

from app.ast.typescript_parser import TypeScriptASTParser
from app.schemas.ast import LanguageName

_JS_LANGUAGE = Language(tree_sitter_javascript.language())


class JavaScriptASTParser(TypeScriptASTParser):
    """Tree-sitter AST parser for JavaScript/JSX (`.js`, `.jsx`, `.mjs`, `.cjs`).

    Extracts classes, methods, constructors, functions, arrow functions,
    React JSX components, and Express/Next.js routes with `signature_hash` and `body_hash`.
    """

    @property
    def language_name(self) -> LanguageName:
        return "javascript"

    def get_language(self) -> Language:
        return _JS_LANGUAGE
