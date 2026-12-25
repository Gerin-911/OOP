from __future__ import annotations

import hashlib
from collections.abc import Iterable

from tree_sitter import Node


def normalize_whitespace(text: str) -> str:
    """Collapse consecutive whitespace into single spaces for deterministic hashing."""
    return " ".join(text.split())


def sha256_text(text: str) -> str:
    """Return the lowercase hexadecimal SHA-256 digest of UTF-8 text."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def compute_signature_hash(signature: str) -> str:
    """Compute a deterministic SHA-256 hash of a normalized entity signature."""
    return sha256_text(normalize_whitespace(signature))


def extract_code_without_comments(
    source_bytes: bytes,
    node: Node | None,
    comment_node_types: frozenset[str],
) -> str:
    """Extract source text for an AST node while skipping comment nodes only.

    Because traversal relies on tree-sitter node boundaries rather than regex,
    comment-like tokens inside string literals remain preserved as real code.
    """
    if node is None:
        return ""

    excluded_ranges: list[tuple[int, int]] = []

    def _collect_comments(current: Node) -> None:
        if current.type in comment_node_types:
            excluded_ranges.append((current.start_byte, current.end_byte))
            return
        for child in current.children:
            _collect_comments(child)

    _collect_comments(node)
    if not excluded_ranges:
        return source_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")

    parts: list[bytes] = []
    cursor = node.start_byte
    for start, end in excluded_ranges:
        if start > cursor:
            parts.append(source_bytes[cursor:start])
        cursor = max(cursor, end)
    if cursor < node.end_byte:
        parts.append(source_bytes[cursor : node.end_byte])
    return b"".join(parts).decode("utf-8", errors="replace")


def compute_body_hash(
    source_bytes: bytes,
    body_node: Node | None,
    comment_node_types: frozenset[str],
) -> str:
    """Compute SHA-256 of an entity body with AST comments and redundant whitespace removed."""
    cleaned = extract_code_without_comments(source_bytes, body_node, comment_node_types)
    return sha256_text(normalize_whitespace(cleaned))


def join_url_paths(*segments: str | None) -> str:
    """Join base and route path segments cleanly into a single normalized URL path."""
    cleaned: list[str] = []
    for seg in segments:
        if not seg:
            continue
        stripped = seg.strip().strip("/")
        if stripped:
            cleaned.append(stripped)
    if not cleaned:
        return "/"
    return "/" + "/".join(cleaned)


def node_text(source_bytes: bytes, node: Node | None) -> str:
    """Decode the exact UTF-8 source slice corresponding to a tree-sitter Node."""
    if node is None:
        return ""
    return source_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def find_children_by_types(node: Node, types: Iterable[str]) -> list[Node]:
    """Return direct children of `node` whose type is in `types`."""
    type_set = set(types)
    return [child for child in node.children if child.type in type_set]
