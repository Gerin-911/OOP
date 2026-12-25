from __future__ import annotations

from dataclasses import dataclass

import tree_sitter_python
from tree_sitter import Language, Node, Tree

from app.ast.base import BaseASTParser
from app.ast.hashing import (
    compute_body_hash,
    compute_signature_hash,
    join_url_paths,
    node_text,
    normalize_whitespace,
)
from app.schemas.ast import ASTEntity

_PYTHON_LANGUAGE = Language(tree_sitter_python.language())
_PYTHON_COMMENTS = frozenset({"comment"})

_HTTP_DECORATOR_METHODS = frozenset({"get", "post", "put", "delete", "patch", "options", "head"})


@dataclass(frozen=True)
class _PythonEndpointSpec:
    http_method: str
    path: str


class PythonASTParser(BaseASTParser):
    """Tree-sitter AST parser for Python classes, methods, functions & FastAPI/Flask endpoints."""

    comment_node_types = _PYTHON_COMMENTS

    @property
    def language_name(self) -> str:
        return "python"

    def get_language(self) -> Language:
        return _PYTHON_LANGUAGE

    def extract_entities(self, tree: Tree, source_bytes: bytes) -> list[ASTEntity]:
        entities: list[ASTEntity] = []
        router_prefixes = self._collect_router_prefixes(tree.root_node, source_bytes)
        self._walk_scope(
            tree.root_node,
            source_bytes,
            entities,
            parent_name=None,
            router_prefixes=router_prefixes,
        )
        return entities

    def _collect_router_prefixes(self, root: Node, source_bytes: bytes) -> dict[str, str]:
        """Collect FastAPI APIRouter(prefix=...) and Flask Blueprint(url_prefix=...) variables."""
        prefixes: dict[str, str] = {}
        for child in root.children:
            if child.type != "expression_statement":
                continue
            for expr in child.named_children:
                if expr.type != "assignment":
                    continue
                left = expr.child_by_field_name("left")
                right = expr.child_by_field_name("right")
                if left is None or right is None or left.type != "identifier":
                    continue
                if right.type != "call":
                    continue
                func_name = self._callable_simple_name(
                    right.child_by_field_name("function"),
                    source_bytes,
                )
                if func_name not in {"APIRouter", "Blueprint"}:
                    continue
                args = right.child_by_field_name("arguments")
                if args is None:
                    continue
                prefix_key = "prefix" if func_name == "APIRouter" else "url_prefix"
                prefix_val = self._extract_keyword_string(args, prefix_key, source_bytes)
                if prefix_val is not None:
                    var_name = node_text(source_bytes, left).strip()
                    prefixes[var_name] = prefix_val
        return prefixes

    def _walk_scope(
        self,
        scope_node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        router_prefixes: dict[str, str],
    ) -> None:
        for child in scope_node.children:
            if child.type == "decorated_definition":
                decorators = [c for c in child.children if c.type == "decorator"]
                definition = child.child_by_field_name("definition")
                if definition is None:
                    continue
                if definition.type == "class_definition":
                    self._visit_class(
                        definition,
                        source_bytes,
                        entities,
                        parent_name=parent_name,
                        decorator_nodes=decorators,
                        router_prefixes=router_prefixes,
                        outer_node=child,
                    )
                elif definition.type == "function_definition":
                    self._visit_function(
                        definition,
                        source_bytes,
                        entities,
                        parent_name=parent_name,
                        decorator_nodes=decorators,
                        router_prefixes=router_prefixes,
                        outer_node=child,
                    )
            elif child.type == "class_definition":
                self._visit_class(
                    child,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                    decorator_nodes=[],
                    router_prefixes=router_prefixes,
                    outer_node=child,
                )
            elif child.type == "function_definition":
                self._visit_function(
                    child,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                    decorator_nodes=[],
                    router_prefixes=router_prefixes,
                    outer_node=child,
                )

    def _visit_class(
        self,
        node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        decorator_nodes: list[Node],
        router_prefixes: dict[str, str],
        outer_node: Node,
    ) -> None:
        name = node_text(source_bytes, node.child_by_field_name("name"))
        if not name:
            return

        qualified_name = f"{parent_name}.{name}" if parent_name else name
        decorators = [normalize_whitespace(node_text(source_bytes, d)) for d in decorator_nodes]
        body_node = node.child_by_field_name("body")

        superclasses = node.child_by_field_name("superclasses")
        if superclasses is not None:
            sig_text = f"class {name}{normalize_whitespace(node_text(source_bytes, superclasses))}"
        else:
            sig_text = f"class {name}"

        entities.append(
            ASTEntity(
                kind="class",
                name=name,
                qualified_name=qualified_name,
                parent_name=parent_name,
                start_line=outer_node.start_point[0] + 1,
                end_line=outer_node.end_point[0] + 1,
                signature=sig_text,
                signature_hash=compute_signature_hash(sig_text),
                body_hash=compute_body_hash(source_bytes, body_node, self.comment_node_types),
                decorators=decorators,
            )
        )

        if body_node is not None:
            self._walk_scope(
                body_node,
                source_bytes,
                entities,
                parent_name=qualified_name,
                router_prefixes=router_prefixes,
            )

    def _visit_function(
        self,
        node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        decorator_nodes: list[Node],
        router_prefixes: dict[str, str],
        outer_node: Node,
    ) -> None:
        name = node_text(source_bytes, node.child_by_field_name("name"))
        if not name:
            return

        kind = "method" if parent_name else "function"
        qualified_name = f"{parent_name}.{name}" if parent_name else name
        decorators = [normalize_whitespace(node_text(source_bytes, d)) for d in decorator_nodes]
        is_async = any(child.type == "async" for child in node.children)

        params_node = node.child_by_field_name("parameters")
        parameters = self._extract_parameters(params_node, source_bytes)
        return_type_node = node.child_by_field_name("return_type")
        return_type = normalize_whitespace(node_text(source_bytes, return_type_node)) or None
        body_node = node.child_by_field_name("body")

        prefix = "async def" if is_async else "def"
        sig_text = f"{prefix} {name}({', '.join(parameters)})"
        if return_type:
            sig_text = f"{sig_text} -> {return_type}"

        sig_hash = compute_signature_hash(sig_text)
        body_hash = compute_body_hash(source_bytes, body_node, self.comment_node_types)

        entities.append(
            ASTEntity(
                kind=kind,
                name=name,
                qualified_name=qualified_name,
                parent_name=parent_name,
                start_line=outer_node.start_point[0] + 1,
                end_line=outer_node.end_point[0] + 1,
                signature=sig_text,
                signature_hash=sig_hash,
                body_hash=body_hash,
                parameters=parameters,
                return_type=return_type,
                decorators=decorators,
                is_async=is_async,
            )
        )

        endpoint_specs = self._extract_endpoints(decorator_nodes, source_bytes, router_prefixes)
        for spec in endpoint_specs:
            endpoint_sig = f"{spec.http_method} {spec.path} -> {sig_text}"
            entities.append(
                ASTEntity(
                    kind="endpoint",
                    name=name,
                    qualified_name=qualified_name,
                    parent_name=parent_name,
                    start_line=outer_node.start_point[0] + 1,
                    end_line=outer_node.end_point[0] + 1,
                    signature=endpoint_sig,
                    signature_hash=compute_signature_hash(endpoint_sig),
                    body_hash=body_hash,
                    parameters=parameters,
                    return_type=return_type,
                    decorators=decorators,
                    http_method=spec.http_method,
                    path=spec.path,
                    is_async=is_async,
                )
            )

    def _extract_parameters(self, params_node: Node | None, source_bytes: bytes) -> list[str]:
        if params_node is None:
            return []
        ignored = {"(", ")", ",", "positional_separator", "keyword_separator", "comment"}
        params: list[str] = []
        for child in params_node.children:
            if child.type in ignored:
                continue
            txt = normalize_whitespace(node_text(source_bytes, child))
            if txt:
                params.append(txt)
        return params

    def _extract_endpoints(
        self,
        decorator_nodes: list[Node],
        source_bytes: bytes,
        router_prefixes: dict[str, str],
    ) -> list[_PythonEndpointSpec]:
        specs: list[_PythonEndpointSpec] = []

        for dec in decorator_nodes:
            call_node = next((c for c in dec.named_children if c.type == "call"), None)
            if call_node is None:
                continue
            func_node = call_node.child_by_field_name("function")
            if func_node is None or func_node.type != "attribute":
                continue

            obj_name = node_text(source_bytes, func_node.child_by_field_name("object")).strip()
            attr_name = node_text(source_bytes, func_node.child_by_field_name("attribute")).strip()
            args_node = call_node.child_by_field_name("arguments")
            if args_node is None:
                continue

            base_prefix = router_prefixes.get(obj_name, "")
            rel_path = self._extract_route_path(args_node, source_bytes)
            if rel_path is None:
                continue
            full_path = join_url_paths(base_prefix, rel_path)

            attr_lower = attr_name.lower()
            if attr_lower in _HTTP_DECORATOR_METHODS:
                specs.append(_PythonEndpointSpec(http_method=attr_lower.upper(), path=full_path))
            elif attr_lower in {"api_route", "route"}:
                methods = self._extract_route_methods(args_node, source_bytes)
                if not methods:
                    methods = ["GET"] if attr_lower == "route" else ["ANY"]
                for method in methods:
                    specs.append(_PythonEndpointSpec(http_method=method, path=full_path))

        return specs

    def _extract_route_path(self, args_node: Node, source_bytes: bytes) -> str | None:
        # First positional string argument
        for child in args_node.named_children:
            if child.type == "keyword_argument":
                key = node_text(source_bytes, child.child_by_field_name("name")).strip()
                if key in {"path", "rule"}:
                    return self._decode_string_node(
                        child.child_by_field_name("value"),
                        source_bytes,
                    )
                continue
            decoded = self._decode_string_node(child, source_bytes)
            if decoded is not None:
                return decoded
        return None

    def _extract_route_methods(self, args_node: Node, source_bytes: bytes) -> list[str]:
        for child in args_node.named_children:
            if child.type != "keyword_argument":
                continue
            key = node_text(source_bytes, child.child_by_field_name("name")).strip()
            if key != "methods":
                continue
            val = child.child_by_field_name("value")
            if val is None or val.type not in {"list", "tuple", "set"}:
                return []
            methods: list[str] = []
            for item in val.named_children:
                decoded = self._decode_string_node(item, source_bytes)
                if decoded:
                    methods.append(decoded.strip().upper())
            return methods
        return []

    def _extract_keyword_string(
        self,
        args_node: Node,
        keyword: str,
        source_bytes: bytes,
    ) -> str | None:
        for child in args_node.named_children:
            if child.type != "keyword_argument":
                continue
            key = node_text(source_bytes, child.child_by_field_name("name")).strip()
            if key == keyword:
                return self._decode_string_node(child.child_by_field_name("value"), source_bytes)
        return None

    @staticmethod
    def _callable_simple_name(node: Node | None, source_bytes: bytes) -> str:
        if node is None:
            return ""
        if node.type == "identifier":
            return node_text(source_bytes, node).strip()
        if node.type == "attribute":
            return node_text(source_bytes, node.child_by_field_name("attribute")).strip()
        return ""

    def _decode_string_node(self, node: Node | None, source_bytes: bytes) -> str | None:
        if node is None:
            return None
        if node.type == "string":
            parts: list[str] = []
            for child in node.children:
                if child.type in {"string_content", "escape_sequence"}:
                    parts.append(node_text(source_bytes, child))
            return "".join(parts)
        if node.type == "concatenated_string":
            combined: list[str] = []
            for child in node.named_children:
                piece = self._decode_string_node(child, source_bytes)
                if piece is not None:
                    combined.append(piece)
            return "".join(combined)
        return None
