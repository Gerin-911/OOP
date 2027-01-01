from __future__ import annotations

from pathlib import PurePosixPath

import tree_sitter_typescript
from tree_sitter import Language, Node, Tree

from app.ast.base import BaseASTParser
from app.ast.hashing import (
    compute_body_hash,
    compute_signature_hash,
    join_url_paths,
    node_text,
    normalize_whitespace,
)
from app.schemas.ast import ASTEntity, LanguageName

_TS_LANGUAGE = Language(tree_sitter_typescript.language_typescript())
_TSX_LANGUAGE = Language(tree_sitter_typescript.language_tsx())
_TS_COMMENTS = frozenset({"comment"})

_EXPRESS_METHODS = frozenset({"get", "post", "put", "delete", "patch", "options", "head", "all"})
_NEXT_HTTP_METHODS = frozenset({"GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"})
_JSX_NODE_TYPES = frozenset({"jsx_element", "jsx_self_closing_element", "jsx_fragment"})
_REACT_TYPE_HINTS = (
    "React.FC",
    "React.FunctionComponent",
    "React.ReactElement",
    "React.ReactNode",
    "JSX.Element",
    "FC<",
    "FunctionComponent<",
    "ReactElement",
    "ReactNode",
)
_REACT_WRAPPERS = frozenset({"memo", "forwardRef"})


def _derive_next_route_path(file_path: str | None) -> str | None:
    """Derive a Next.js App Router or Pages API URL path strictly from file_path segments."""
    if not file_path:
        return None
    normalized = file_path.replace("\\", "/")
    parts = [p for p in PurePosixPath(normalized).parts if p not in {"/", ".", ""}]

    # Next.js App Router: .../app/<segments>/route.(ts|tsx|js|jsx)
    filename = parts[-1].lower() if parts else ""
    stem = PurePosixPath(filename).stem
    if stem == "route" and "app" in parts:
        app_idx = len(parts) - 1 - parts[::-1].index("app")
        route_segments = [
            seg
            for seg in parts[app_idx + 1 : -1]
            if not (seg.startswith("(") and seg.endswith(")"))
        ]
        return join_url_paths(*route_segments)

    # Next.js Pages Router API: .../pages/api/<segments>.(ts|tsx|js|jsx)
    if "pages" in parts:
        pages_idx = len(parts) - 1 - parts[::-1].index("pages")
        sub = list(parts[pages_idx + 1 :])
        if sub and sub[0] == "api":
            sub[-1] = PurePosixPath(sub[-1]).stem
            if sub[-1] == "index":
                sub.pop()
            return join_url_paths(*sub)

    return None


def _is_next_route_file(file_path: str | None) -> bool:
    if not file_path:
        return False
    normalized = file_path.replace("\\", "/").lower()
    stem = PurePosixPath(normalized).stem
    return stem == "route"


def _is_pascal_case(name: str) -> bool:
    if not name or not name[0].isupper():
        return False
    # Exclude ALL_CAPS constants like API_URL or MAX_RETRIES
    return any(ch.islower() for ch in name)


def _contains_jsx(node: Node | None) -> bool:
    if node is None:
        return False
    if node.type in _JSX_NODE_TYPES:
        return True
    return any(_contains_jsx(child) for child in node.children)


def _type_indicates_react_component(type_text: str | None) -> bool:
    if not type_text:
        return False
    return any(hint in type_text for hint in _REACT_TYPE_HINTS)


class TypeScriptASTParser(BaseASTParser):
    """Tree-sitter AST parser for TypeScript (`.ts`) classes, interfaces, functions & routes."""

    comment_node_types = _TS_COMMENTS

    def __init__(self) -> None:
        super().__init__()

    @property
    def language_name(self) -> LanguageName:
        return "typescript"

    def get_language(self) -> Language:
        return _TS_LANGUAGE

    def parse(self, source_code: str, *, file_path: str | None = None):
        self._thread_local.file_path = file_path
        try:
            return super().parse(source_code, file_path=file_path)
        finally:
            self._thread_local.file_path = None

    def extract_entities(self, tree: Tree, source_bytes: bytes) -> list[ASTEntity]:
        entities: list[ASTEntity] = []
        router_prefixes = self._collect_express_mounts(tree.root_node, source_bytes)
        file_path: str | None = getattr(self._thread_local, "file_path", None)
        self._walk_scope(
            tree.root_node,
            source_bytes,
            entities,
            parent_name=None,
            router_prefixes=router_prefixes,
            file_path=file_path,
        )
        return entities

    def _collect_express_mounts(self, root: Node, source_bytes: bytes) -> dict[str, str]:
        """Collect Express router mount prefixes like `app.use('/api/v1', userRouter)`."""
        prefixes: dict[str, str] = {}
        for child in root.children:
            if child.type != "expression_statement":
                continue
            call = next((c for c in child.named_children if c.type == "call_expression"), None)
            if call is None:
                continue
            func = call.child_by_field_name("function")
            if func is None or func.type != "member_expression":
                continue
            prop = node_text(source_bytes, func.child_by_field_name("property")).strip()
            if prop != "use":
                continue
            args = call.child_by_field_name("arguments")
            if args is None or len(args.named_children) < 2:
                continue
            first_arg = args.named_children[0]
            mount_path = self._decode_string(first_arg, source_bytes)
            if not mount_path:
                continue
            for handler_arg in args.named_children[1:]:
                if handler_arg.type == "identifier":
                    router_var = node_text(source_bytes, handler_arg).strip()
                    prefixes[router_var] = mount_path
        return prefixes

    def _walk_scope(
        self,
        scope: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        router_prefixes: dict[str, str],
        file_path: str | None,
    ) -> None:
        for child in scope.children:
            is_exported = False
            is_default_export = False
            target = child
            decorators: list[str] = []

            if child.type == "export_statement":
                is_exported = True
                is_default_export = any(c.type == "default" for c in child.children)
                decorators = [
                    normalize_whitespace(node_text(source_bytes, c))
                    for c in child.children
                    if c.type == "decorator"
                ]
                decl = child.child_by_field_name("declaration")
                if decl is not None:
                    target = decl
                elif is_default_export:
                    self._maybe_visit_next_pages_default(
                        child,
                        source_bytes,
                        entities,
                        file_path=file_path,
                    )
                    continue
                else:
                    continue

            if target.type == "decorator":
                continue

            if target.type in {"class_declaration", "abstract_class_declaration"}:
                self._visit_class(
                    target,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                    extra_decorators=decorators,
                    router_prefixes=router_prefixes,
                    file_path=file_path,
                )
            elif target.type == "interface_declaration":
                self._visit_interface(
                    target,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                )
            elif target.type == "function_declaration":
                self._visit_function(
                    target,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                    is_exported=is_exported,
                    is_default_export=is_default_export,
                    file_path=file_path,
                )
            elif target.type in {"lexical_declaration", "variable_declaration"}:
                self._visit_variable_declaration(
                    target,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                    is_exported=is_exported,
                )
            elif target.type == "expression_statement" and parent_name is None:
                self._maybe_visit_express_route(
                    target,
                    source_bytes,
                    entities,
                    router_prefixes=router_prefixes,
                )

    def _visit_class(
        self,
        node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        extra_decorators: list[str],
        router_prefixes: dict[str, str],
        file_path: str | None,
    ) -> None:
        name = node_text(source_bytes, node.child_by_field_name("name")).strip()
        if not name:
            return

        qualified_name = f"{parent_name}.{name}" if parent_name else name
        own_decorators = [
            normalize_whitespace(node_text(source_bytes, c))
            for c in node.children
            if c.type == "decorator"
        ]
        decorators = extra_decorators + own_decorators
        body_node = node.child_by_field_name("body")
        sig_text = self._slice_before_body(source_bytes, node, body_node)

        entities.append(
            ASTEntity(
                kind="class",
                name=name,
                qualified_name=qualified_name,
                parent_name=parent_name,
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                signature=sig_text,
                signature_hash=compute_signature_hash(sig_text),
                body_hash=compute_body_hash(source_bytes, body_node, self.comment_node_types),
                decorators=decorators,
            )
        )

        if body_node is None:
            return

        for member in body_node.children:
            if member.type == "method_definition":
                self._visit_class_method(
                    member,
                    source_bytes,
                    entities,
                    parent_name=qualified_name,
                )

    def _visit_class_method(
        self,
        node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str,
    ) -> None:
        name = node_text(source_bytes, node.child_by_field_name("name")).strip()
        if not name:
            return

        kind = "constructor" if name == "constructor" else "method"
        qualified_name = f"{parent_name}.{name}"
        is_async = any(c.type == "async" for c in node.children)
        decorators = [
            normalize_whitespace(node_text(source_bytes, c))
            for c in node.children
            if c.type == "decorator"
        ]
        parameters = self._extract_parameters(node.child_by_field_name("parameters"), source_bytes)
        return_type = self._clean_type_annotation(
            node.child_by_field_name("return_type"),
            source_bytes,
        )
        body_node = node.child_by_field_name("body")
        sig_text = self._slice_before_body(source_bytes, node, body_node)

        entities.append(
            ASTEntity(
                kind=kind,
                name=name,
                qualified_name=qualified_name,
                parent_name=parent_name,
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                signature=sig_text,
                signature_hash=compute_signature_hash(sig_text),
                body_hash=compute_body_hash(source_bytes, body_node, self.comment_node_types),
                parameters=parameters,
                return_type=return_type,
                decorators=decorators,
                is_async=is_async,
            )
        )

    def _visit_interface(
        self,
        node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
    ) -> None:
        name = node_text(source_bytes, node.child_by_field_name("name")).strip()
        if not name:
            return

        qualified_name = f"{parent_name}.{name}" if parent_name else name
        body_node = node.child_by_field_name("body")
        sig_text = self._slice_before_body(source_bytes, node, body_node)

        entities.append(
            ASTEntity(
                kind="interface",
                name=name,
                qualified_name=qualified_name,
                parent_name=parent_name,
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                signature=sig_text,
                signature_hash=compute_signature_hash(sig_text),
                body_hash=compute_body_hash(source_bytes, body_node, self.comment_node_types),
            )
        )

    def _visit_function(
        self,
        node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        is_exported: bool,
        is_default_export: bool,
        file_path: str | None,
    ) -> None:
        name = node_text(source_bytes, node.child_by_field_name("name")).strip()
        if not name:
            return

        qualified_name = f"{parent_name}.{name}" if parent_name else name
        is_async = any(c.type == "async" for c in node.children)
        parameters = self._extract_parameters(node.child_by_field_name("parameters"), source_bytes)
        return_type = self._clean_type_annotation(
            node.child_by_field_name("return_type"),
            source_bytes,
        )
        body_node = node.child_by_field_name("body")

        is_component = _is_pascal_case(name) and (
            _contains_jsx(body_node) or _type_indicates_react_component(return_type)
        )
        kind = "component" if is_component else ("method" if parent_name else "function")

        prefix = "async function" if is_async else "function"
        sig_text = f"{prefix} {name}({', '.join(parameters)})"
        if return_type:
            sig_text = f"{sig_text}: {return_type}"

        sig_hash = compute_signature_hash(sig_text)
        body_hash = compute_body_hash(source_bytes, body_node, self.comment_node_types)

        entities.append(
            ASTEntity(
                kind=kind,
                name=name,
                qualified_name=qualified_name,
                parent_name=parent_name,
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                signature=sig_text,
                signature_hash=sig_hash,
                body_hash=body_hash,
                parameters=parameters,
                return_type=return_type,
                is_async=is_async,
            )
        )

        # Next.js App Router route handler: export [async] function GET/POST/...
        if is_exported and parent_name is None and name in _NEXT_HTTP_METHODS:
            route_path = _derive_next_route_path(file_path)
            if route_path is not None or _is_next_route_file(file_path):
                resolved_path = route_path or "/"
                ep_sig = f"{name} {resolved_path} -> {sig_text}"
                entities.append(
                    ASTEntity(
                        kind="endpoint",
                        name=name,
                        qualified_name=name,
                        parent_name=None,
                        start_line=node.start_point[0] + 1,
                        end_line=node.end_point[0] + 1,
                        signature=ep_sig,
                        signature_hash=compute_signature_hash(ep_sig),
                        body_hash=body_hash,
                        parameters=parameters,
                        return_type=return_type,
                        http_method=name,
                        path=resolved_path,
                        is_async=is_async,
                    )
                )
        elif (
            is_default_export
            and file_path
            and "/pages/api/" in file_path.replace("\\", "/")
        ):
            resolved_path = _derive_next_route_path(file_path) or "/api"
            ep_sig = f"ANY {resolved_path} -> {sig_text}"
            entities.append(
                ASTEntity(
                    kind="endpoint",
                    name=name,
                    qualified_name=name,
                    parent_name=None,
                    start_line=node.start_point[0] + 1,
                    end_line=node.end_point[0] + 1,
                    signature=ep_sig,
                    signature_hash=compute_signature_hash(ep_sig),
                    body_hash=body_hash,
                    parameters=parameters,
                    return_type=return_type,
                    http_method="ANY",
                    path=resolved_path,
                    is_async=is_async,
                )
            )

    def _visit_variable_declaration(
        self,
        decl_node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        is_exported: bool,
    ) -> None:
        for child in decl_node.children:
            if child.type != "variable_declarator":
                continue
            name_node = child.child_by_field_name("name")
            if name_node is None or name_node.type != "identifier":
                continue
            name = node_text(source_bytes, name_node).strip()
            value_node = child.child_by_field_name("value")
            if value_node is None:
                continue

            type_node = child.child_by_field_name("type")
            var_type = self._clean_type_annotation(type_node, source_bytes)

            fn_node = self._unwrap_function_value(value_node, source_bytes)
            if fn_node is None:
                continue

            is_async = any(c.type == "async" for c in fn_node.children)
            parameters = self._extract_parameters(
                fn_node.child_by_field_name("parameters"),
                source_bytes,
            )
            return_type = self._clean_type_annotation(
                fn_node.child_by_field_name("return_type"),
                source_bytes,
            )
            body_node = fn_node.child_by_field_name("body")

            is_component = _is_pascal_case(name) and (
                _contains_jsx(body_node)
                or _type_indicates_react_component(var_type)
                or _type_indicates_react_component(return_type)
            )
            kind = "component" if is_component else "function"
            qualified_name = f"{parent_name}.{name}" if parent_name else name

            async_prefix = "async " if is_async else ""
            type_suffix = f": {var_type}" if var_type else ""
            ret_suffix = f": {return_type}" if return_type else ""
            sig_text = (
                f"const {name}{type_suffix} = "
                f"{async_prefix}({', '.join(parameters)}){ret_suffix}"
            )

            entities.append(
                ASTEntity(
                    kind=kind,
                    name=name,
                    qualified_name=qualified_name,
                    parent_name=parent_name,
                    start_line=decl_node.start_point[0] + 1,
                    end_line=decl_node.end_point[0] + 1,
                    signature=sig_text,
                    signature_hash=compute_signature_hash(sig_text),
                    body_hash=compute_body_hash(source_bytes, body_node, self.comment_node_types),
                    parameters=parameters,
                    return_type=return_type or var_type,
                    is_async=is_async,
                )
            )

    def _maybe_visit_express_route(
        self,
        expr_stmt: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        router_prefixes: dict[str, str],
    ) -> None:
        call = next((c for c in expr_stmt.named_children if c.type == "call_expression"), None)
        if call is None:
            return
        func = call.child_by_field_name("function")
        if func is None or func.type != "member_expression":
            return

        obj_name = node_text(source_bytes, func.child_by_field_name("object")).strip()
        prop_name = node_text(source_bytes, func.child_by_field_name("property")).strip().lower()
        if prop_name not in _EXPRESS_METHODS:
            return

        args = call.child_by_field_name("arguments")
        if args is None or not args.named_children:
            return

        rel_path = self._decode_string(args.named_children[0], source_bytes)
        if rel_path is None:
            return

        base_prefix = router_prefixes.get(obj_name, "")
        full_path = join_url_paths(base_prefix, rel_path)
        http_method = "ANY" if prop_name == "all" else prop_name.upper()

        handler_node = args.named_children[-1] if len(args.named_children) >= 2 else None
        handler_name = self._describe_handler_name(
            handler_node,
            source_bytes,
            http_method,
            full_path,
        )
        sig_text = f"{http_method} {full_path} -> {obj_name}.{prop_name}({handler_name})"
        body_node = (
            handler_node.child_by_field_name("body")
            if handler_node is not None
            and handler_node.type in {"arrow_function", "function_expression"}
            else handler_node
        )

        entities.append(
            ASTEntity(
                kind="endpoint",
                name=handler_name,
                qualified_name=f"{http_method} {full_path}",
                parent_name=obj_name,
                start_line=expr_stmt.start_point[0] + 1,
                end_line=expr_stmt.end_point[0] + 1,
                signature=sig_text,
                signature_hash=compute_signature_hash(sig_text),
                body_hash=compute_body_hash(source_bytes, body_node, self.comment_node_types),
                http_method=http_method,
                path=full_path,
            )
        )

    def _maybe_visit_next_pages_default(
        self,
        export_stmt: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        file_path: str | None,
    ) -> None:
        if not file_path or "/pages/api/" not in file_path.replace("\\", "/"):
            return
        value_node = export_stmt.child_by_field_name("value")
        if value_node is None:
            return
        resolved_path = _derive_next_route_path(file_path) or "/api"
        sig_text = f"ANY {resolved_path} -> default"
        entities.append(
            ASTEntity(
                kind="endpoint",
                name="default",
                qualified_name=f"ANY {resolved_path}",
                parent_name=None,
                start_line=export_stmt.start_point[0] + 1,
                end_line=export_stmt.end_point[0] + 1,
                signature=sig_text,
                signature_hash=compute_signature_hash(sig_text),
                body_hash=compute_body_hash(source_bytes, value_node, self.comment_node_types),
                http_method="ANY",
                path=resolved_path,
            )
        )

    def _unwrap_function_value(self, node: Node, source_bytes: bytes) -> Node | None:
        if node.type in {"arrow_function", "function_expression"}:
            return node
        if node.type == "call_expression":
            callee = node.child_by_field_name("function")
            callee_name = self._callee_simple_name(callee, source_bytes)
            if callee_name in _REACT_WRAPPERS:
                args = node.child_by_field_name("arguments")
                if args is not None and args.named_children:
                    return self._unwrap_function_value(args.named_children[0], source_bytes)
        return None

    @staticmethod
    def _callee_simple_name(node: Node | None, source_bytes: bytes) -> str:
        if node is None:
            return ""
        if node.type == "identifier":
            return node_text(source_bytes, node).strip()
        if node.type == "member_expression":
            return node_text(source_bytes, node.child_by_field_name("property")).strip()
        return ""

    @staticmethod
    def _describe_handler_name(
        handler_node: Node | None,
        source_bytes: bytes,
        http_method: str,
        full_path: str,
    ) -> str:
        if handler_node is not None and handler_node.type == "identifier":
            return node_text(source_bytes, handler_node).strip()
        return f"{http_method.lower()}_{full_path.strip('/').replace('/', '_') or 'root'}"

    def _extract_parameters(self, params_node: Node | None, source_bytes: bytes) -> list[str]:
        if params_node is None:
            return []
        params: list[str] = []
        for child in params_node.named_children:
            txt = normalize_whitespace(node_text(source_bytes, child))
            if txt:
                params.append(txt)
        return params

    @staticmethod
    def _clean_type_annotation(node: Node | None, source_bytes: bytes) -> str | None:
        if node is None:
            return None
        txt = normalize_whitespace(node_text(source_bytes, node))
        if txt.startswith(":"):
            txt = txt[1:].strip()
        return txt or None

    def _slice_before_body(
        self,
        source_bytes: bytes,
        node: Node,
        body_node: Node | None,
    ) -> str:
        end_byte = body_node.start_byte if body_node is not None else node.end_byte
        raw = source_bytes[node.start_byte : end_byte].decode("utf-8", errors="replace")
        return normalize_whitespace(raw.rstrip().rstrip(";"))

    def _decode_string(self, node: Node | None, source_bytes: bytes) -> str | None:
        if node is None:
            return None
        if node.type == "string":
            parts = [
                node_text(source_bytes, child)
                for child in node.children
                if child.type in {"string_fragment", "escape_sequence"}
            ]
            return "".join(parts)
        if node.type == "template_string":
            # Only decode static template strings without dynamic interpolation
            if any(c.type == "template_substitution" for c in node.children):
                return None
            parts = [
                node_text(source_bytes, child)
                for child in node.children
                if child.type in {"string_fragment", "escape_sequence"}
            ]
            return "".join(parts)
        return None


class TSXASTParser(TypeScriptASTParser):
    """Tree-sitter AST parser for TSX (`.tsx`) including React JSX components."""

    @property
    def language_name(self) -> LanguageName:
        return "tsx"

    def get_language(self) -> Language:
        return _TSX_LANGUAGE
