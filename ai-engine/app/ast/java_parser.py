from __future__ import annotations

from dataclasses import dataclass

import tree_sitter_java
from tree_sitter import Language, Node, Tree

from app.ast.base import BaseASTParser
from app.ast.hashing import (
    compute_body_hash,
    compute_signature_hash,
    join_url_paths,
    node_text,
    normalize_whitespace,
)
from app.schemas.ast import ASTEntity, EntityKind

_JAVA_LANGUAGE = Language(tree_sitter_java.language())
_JAVA_COMMENTS = frozenset({"line_comment", "block_comment"})

_TYPE_NODE_TO_KIND: dict[str, EntityKind] = {
    "class_declaration": "class",
    "interface_declaration": "interface",
    "enum_declaration": "enum",
    "record_declaration": "record",
}

_SPRING_MAPPING_METHODS: dict[str, str] = {
    "GetMapping": "GET",
    "PostMapping": "POST",
    "PutMapping": "PUT",
    "DeleteMapping": "DELETE",
    "PatchMapping": "PATCH",
}

_JAXRS_HTTP_METHODS = frozenset({"GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"})


@dataclass(frozen=True)
class _JavaEndpointSpec:
    http_method: str
    path: str


class JavaASTParser(BaseASTParser):
    """Tree-sitter AST parser for Java classes, interfaces, records, enums, methods & endpoints."""

    comment_node_types = _JAVA_COMMENTS

    @property
    def language_name(self) -> str:
        return "java"

    def get_language(self) -> Language:
        return _JAVA_LANGUAGE

    def extract_entities(self, tree: Tree, source_bytes: bytes) -> list[ASTEntity]:
        entities: list[ASTEntity] = []
        self._walk_container(
            tree.root_node,
            source_bytes,
            entities,
            parent_name=None,
            base_paths=[],
        )
        return entities

    def _walk_container(
        self,
        container: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        base_paths: list[str],
    ) -> None:
        for child in container.children:
            if child.type in _TYPE_NODE_TO_KIND:
                self._visit_type(
                    child,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                    inherited_base_paths=base_paths,
                )
            elif child.type == "method_declaration":
                self._visit_method(
                    child,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                    base_paths=base_paths,
                )
            elif child.type == "constructor_declaration":
                self._visit_constructor(
                    child,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                )
            elif child.type == "enum_body_declarations":
                self._walk_container(
                    child,
                    source_bytes,
                    entities,
                    parent_name=parent_name,
                    base_paths=base_paths,
                )

    def _visit_type(
        self,
        node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        inherited_base_paths: list[str],
    ) -> None:
        name_node = node.child_by_field_name("name")
        name = node_text(source_bytes, name_node)
        if not name:
            return

        kind = _TYPE_NODE_TO_KIND[node.type]
        qualified_name = f"{parent_name}.{name}" if parent_name else name
        modifiers_node = self._find_modifiers(node)
        annotations = self._extract_annotation_nodes(modifiers_node)
        decorators = [normalize_whitespace(node_text(source_bytes, ann)) for ann in annotations]

        body_node = node.child_by_field_name("body")
        sig_text = self._slice_before_body(source_bytes, node, body_node)
        parameters = (
            self._extract_parameters(node.child_by_field_name("parameters"), source_bytes)
            if kind == "record"
            else []
        )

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
                decorators=decorators,
            )
        )

        class_paths = self._extract_class_base_paths(annotations, source_bytes)
        if class_paths and inherited_base_paths:
            effective_base_paths = [
                join_url_paths(prefix, suffix)
                for prefix in inherited_base_paths
                for suffix in class_paths
            ]
        elif class_paths:
            effective_base_paths = class_paths
        else:
            effective_base_paths = list(inherited_base_paths)

        if body_node is not None:
            self._walk_container(
                body_node,
                source_bytes,
                entities,
                parent_name=qualified_name,
                base_paths=effective_base_paths,
            )

    def _visit_method(
        self,
        node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
        base_paths: list[str],
    ) -> None:
        name_node = node.child_by_field_name("name")
        name = node_text(source_bytes, name_node)
        if not name:
            return

        qualified_name = f"{parent_name}.{name}" if parent_name else name
        modifiers_node = self._find_modifiers(node)
        annotations = self._extract_annotation_nodes(modifiers_node)
        decorators = [normalize_whitespace(node_text(source_bytes, ann)) for ann in annotations]

        return_type = normalize_whitespace(
            node_text(source_bytes, node.child_by_field_name("type"))
        ) or None
        params_node = node.child_by_field_name("parameters")
        parameters = self._extract_parameters(params_node, source_bytes)
        body_node = node.child_by_field_name("body")

        sig_text = self._build_callable_signature(
            source_bytes,
            modifiers_node=modifiers_node,
            return_type=return_type,
            name=name,
            parameters=parameters,
            node=node,
            body_node=body_node,
        )
        sig_hash = compute_signature_hash(sig_text)
        body_hash = compute_body_hash(source_bytes, body_node, self.comment_node_types)

        entities.append(
            ASTEntity(
                kind="method",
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
                decorators=decorators,
            )
        )

        endpoint_specs = self._extract_method_endpoints(annotations, source_bytes, base_paths)
        for spec in endpoint_specs:
            endpoint_sig = f"{spec.http_method} {spec.path} -> {sig_text}"
            entities.append(
                ASTEntity(
                    kind="endpoint",
                    name=name,
                    qualified_name=qualified_name,
                    parent_name=parent_name,
                    start_line=node.start_point[0] + 1,
                    end_line=node.end_point[0] + 1,
                    signature=endpoint_sig,
                    signature_hash=compute_signature_hash(endpoint_sig),
                    body_hash=body_hash,
                    parameters=parameters,
                    return_type=return_type,
                    decorators=decorators,
                    http_method=spec.http_method,
                    path=spec.path,
                )
            )

    def _visit_constructor(
        self,
        node: Node,
        source_bytes: bytes,
        entities: list[ASTEntity],
        *,
        parent_name: str | None,
    ) -> None:
        name = node_text(source_bytes, node.child_by_field_name("name"))
        if not name:
            return

        qualified_name = f"{parent_name}.{name}" if parent_name else name
        modifiers_node = self._find_modifiers(node)
        annotations = self._extract_annotation_nodes(modifiers_node)
        decorators = [normalize_whitespace(node_text(source_bytes, ann)) for ann in annotations]
        parameters = self._extract_parameters(node.child_by_field_name("parameters"), source_bytes)
        body_node = node.child_by_field_name("body")

        sig_text = self._slice_before_body(source_bytes, node, body_node)
        entities.append(
            ASTEntity(
                kind="constructor",
                name=name,
                qualified_name=qualified_name,
                parent_name=parent_name,
                start_line=node.start_point[0] + 1,
                end_line=node.end_point[0] + 1,
                signature=sig_text,
                signature_hash=compute_signature_hash(sig_text),
                body_hash=compute_body_hash(source_bytes, body_node, self.comment_node_types),
                parameters=parameters,
                decorators=decorators,
            )
        )

    @staticmethod
    def _find_modifiers(node: Node) -> Node | None:
        for child in node.children:
            if child.type == "modifiers":
                return child
        return None

    @staticmethod
    def _extract_annotation_nodes(modifiers_node: Node | None) -> list[Node]:
        if modifiers_node is None:
            return []
        return [
            child
            for child in modifiers_node.children
            if child.type in {"annotation", "marker_annotation"}
        ]

    @staticmethod
    def _annotation_simple_name(ann_node: Node, source_bytes: bytes) -> str:
        name_node = ann_node.child_by_field_name("name")
        raw = node_text(source_bytes, name_node).strip()
        return raw.rsplit(".", 1)[-1]

    def _extract_parameters(self, params_node: Node | None, source_bytes: bytes) -> list[str]:
        if params_node is None:
            return []
        params: list[str] = []
        for child in params_node.children:
            if child.type in {"formal_parameter", "spread_parameter"}:
                params.append(normalize_whitespace(node_text(source_bytes, child)))
        return params

    def _slice_before_body(
        self,
        source_bytes: bytes,
        node: Node,
        body_node: Node | None,
    ) -> str:
        end_byte = body_node.start_byte if body_node is not None else node.end_byte
        raw = source_bytes[node.start_byte : end_byte].decode("utf-8", errors="replace")
        # Exclude annotations from header slice only if trailing ';' exists for abstract methods
        return normalize_whitespace(raw.rstrip().rstrip(";"))

    def _build_callable_signature(
        self,
        source_bytes: bytes,
        *,
        modifiers_node: Node | None,
        return_type: str | None,
        name: str,
        parameters: list[str],
        node: Node,
        body_node: Node | None,
    ) -> str:
        # Exclude annotations from method signature so decorator edits only affect endpoint hash
        non_ann_mods: list[str] = []
        if modifiers_node is not None:
            for child in modifiers_node.children:
                if child.type not in {"annotation", "marker_annotation"}:
                    txt = normalize_whitespace(node_text(source_bytes, child))
                    if txt:
                        non_ann_mods.append(txt)

        parts: list[str] = list(non_ann_mods)
        if return_type:
            parts.append(return_type)
        parts.append(f"{name}({', '.join(parameters)})")

        # Include throws clause if present
        for child in node.children:
            if child.type == "throws":
                parts.append(normalize_whitespace(node_text(source_bytes, child)))
                break

        return normalize_whitespace(" ".join(parts))

    def _extract_class_base_paths(
        self,
        annotations: list[Node],
        source_bytes: bytes,
    ) -> list[str]:
        paths: list[str] = []
        for ann in annotations:
            name = self._annotation_simple_name(ann, source_bytes)
            if name in {"RequestMapping", "Path"}:
                extracted = self._extract_annotation_paths(ann, source_bytes)
                paths.extend(extracted or [""])
        return paths

    def _extract_method_endpoints(
        self,
        annotations: list[Node],
        source_bytes: bytes,
        base_paths: list[str],
    ) -> list[_JavaEndpointSpec]:
        prefixes = base_paths if base_paths else [""]
        specs: list[_JavaEndpointSpec] = []

        jaxrs_methods: list[str] = []
        jaxrs_paths: list[str] = []

        for ann in annotations:
            ann_name = self._annotation_simple_name(ann, source_bytes)

            if ann_name in _SPRING_MAPPING_METHODS:
                http_method = _SPRING_MAPPING_METHODS[ann_name]
                method_paths = self._extract_annotation_paths(ann, source_bytes) or [""]
                for prefix in prefixes:
                    for rel_path in method_paths:
                        specs.append(
                            _JavaEndpointSpec(
                                http_method=http_method,
                                path=join_url_paths(prefix, rel_path),
                            )
                        )
            elif ann_name == "RequestMapping":
                http_methods = self._extract_request_mapping_methods(ann, source_bytes) or ["ANY"]
                method_paths = self._extract_annotation_paths(ann, source_bytes) or [""]
                for http_method in http_methods:
                    for prefix in prefixes:
                        for rel_path in method_paths:
                            specs.append(
                                _JavaEndpointSpec(
                                    http_method=http_method,
                                    path=join_url_paths(prefix, rel_path),
                                )
                            )
            elif ann_name in _JAXRS_HTTP_METHODS:
                jaxrs_methods.append(ann_name)
            elif ann_name == "Path":
                jaxrs_paths.extend(self._extract_annotation_paths(ann, source_bytes) or [""])

        if jaxrs_methods:
            rel_paths = jaxrs_paths or [""]
            for http_method in jaxrs_methods:
                for prefix in prefixes:
                    for rel_path in rel_paths:
                        specs.append(
                            _JavaEndpointSpec(
                                http_method=http_method,
                                path=join_url_paths(prefix, rel_path),
                            )
                        )

        return specs

    def _extract_annotation_paths(self, ann_node: Node, source_bytes: bytes) -> list[str]:
        args_node = ann_node.child_by_field_name("arguments")
        if args_node is None:
            return []

        paths: list[str] = []
        for child in args_node.named_children:
            if child.type == "element_value_pair":
                key = node_text(source_bytes, child.child_by_field_name("key")).strip()
                if key in {"value", "path"}:
                    val_node = child.child_by_field_name("value")
                    paths.extend(self._extract_string_values(val_node, source_bytes))
            else:
                paths.extend(self._extract_string_values(child, source_bytes))
        return paths

    def _extract_request_mapping_methods(self, ann_node: Node, source_bytes: bytes) -> list[str]:
        args_node = ann_node.child_by_field_name("arguments")
        if args_node is None:
            return []

        methods: list[str] = []
        for child in args_node.named_children:
            if child.type != "element_value_pair":
                continue
            key = node_text(source_bytes, child.child_by_field_name("key")).strip()
            if key != "method":
                continue
            val_node = child.child_by_field_name("value")
            methods.extend(self._extract_http_method_enums(val_node, source_bytes))
        return methods

    def _extract_string_values(self, node: Node | None, source_bytes: bytes) -> list[str]:
        if node is None:
            return []
        if node.type == "string_literal":
            return [self._decode_string_literal(node, source_bytes)]
        if node.type == "element_value_array_initializer":
            values: list[str] = []
            for item in node.named_children:
                values.extend(self._extract_string_values(item, source_bytes))
            return values
        if node.type == "binary_expression":
            left = self._extract_string_values(node.child_by_field_name("left"), source_bytes)
            right = self._extract_string_values(node.child_by_field_name("right"), source_bytes)
            if left and right:
                return [left[0] + right[0]]
        return []

    @staticmethod
    def _decode_string_literal(node: Node, source_bytes: bytes) -> str:
        fragments = [
            node_text(source_bytes, child)
            for child in node.children
            if child.type in {"string_fragment", "escape_sequence"}
        ]
        return "".join(fragments)

    def _extract_http_method_enums(self, node: Node | None, source_bytes: bytes) -> list[str]:
        if node is None:
            return []
        if node.type == "field_access":
            field = node_text(source_bytes, node.child_by_field_name("field")).strip().upper()
            return [field] if field else []
        if node.type == "identifier":
            ident = node_text(source_bytes, node).strip().upper()
            return [ident] if ident in _JAXRS_HTTP_METHODS else []
        if node.type == "element_value_array_initializer":
            result: list[str] = []
            for item in node.named_children:
                result.extend(self._extract_http_method_enums(item, source_bytes))
            return result
        return []
