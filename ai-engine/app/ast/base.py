from __future__ import annotations

import threading
import time
from abc import ABC, abstractmethod

from tree_sitter import Language, Parser, Tree

from app.schemas.ast import ASTEntity, ASTParseResponse, LanguageName


class BaseASTParser(ABC):
    """Abstract base class for CPU-only tree-sitter AST parsers.

    Subclasses provide the tree-sitter Language grammar, comment node types,
    and entity extraction logic for classes, methods/functions, and HTTP endpoints.
    """

    comment_node_types: frozenset[str] = frozenset()

    def __init__(self) -> None:
        self._thread_local = threading.local()

    @property
    @abstractmethod
    def language_name(self) -> LanguageName:
        """Canonical language identifier ('java' or 'python')."""

    @abstractmethod
    def get_language(self) -> Language:
        """Return the compiled tree-sitter Language singleton."""

    @abstractmethod
    def extract_entities(self, tree: Tree, source_bytes: bytes) -> list[ASTEntity]:
        """Walk the parsed AST and return extracted code entities."""

    def _get_parser(self) -> Parser:
        """Return a thread-local tree-sitter Parser bound to this language."""
        parser: Parser | None = getattr(self._thread_local, "parser", None)
        if parser is None:
            parser = Parser(self.get_language())
            self._thread_local.parser = parser
        return parser

    def parse(self, source_code: str, *, file_path: str | None = None) -> ASTParseResponse:
        """Parse source_code strictly on CPU and return categorized AST entities."""
        start = time.perf_counter()
        source_bytes = source_code.encode("utf-8")
        tree = self._get_parser().parse(source_bytes)
        entities = self.extract_entities(tree, source_bytes)
        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 3)

        classes = [e for e in entities if e.kind in {"class", "interface", "enum", "record"}]
        methods = [e for e in entities if e.kind in {"method", "constructor", "function"}]
        components = [e for e in entities if e.kind == "component"]
        endpoints = [e for e in entities if e.kind == "endpoint"]
        line_count = len(source_code.splitlines()) if source_code else 0

        return ASTParseResponse(
            language=self.language_name,
            file_path=file_path,
            line_count=line_count,
            parse_time_ms=elapsed_ms,
            device="cpu",
            vram_mb=0.0,
            has_syntax_errors=bool(tree.root_node.has_error),
            classes=classes,
            methods=methods,
            components=components,
            endpoints=endpoints,
            entities=entities,
        )
