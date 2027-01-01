from __future__ import annotations

import re
from dataclasses import dataclass

_HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
_FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")


@dataclass(frozen=True)
class DocumentChunk:
    """Single Markdown chunk aligned to a heading/section hierarchy."""

    chunk_index: int
    heading: str
    chunk_text: str
    source_modality: str = "TEXT"


def chunk_markdown(
    content: str,
    *,
    document_title: str | None = None,
    max_chars: int = 1200,
    overlap_chars: int = 120,
    source_modality: str = "TEXT",
) -> list[DocumentChunk]:
    """Split Markdown documentation into semantic chunks by heading/section.

    - Respects fenced code blocks (` ``` ` / `~~~`) so `#` comments inside code
      blocks are never misread as Markdown headings.
    - Preserves heading breadcrumb context (e.g. `API > Auth > Login`) on each chunk.
    - Splits oversized sections cleanly on paragraph/line boundaries.
    """
    if not content or not content.strip():
        return []

    sections = _split_into_sections(content, default_title=document_title or "")
    chunks: list[DocumentChunk] = []

    for heading_path, body in sections:
        clean_body = body.strip()
        if not clean_body and not heading_path:
            continue

        prefix = f"## {heading_path}\n\n" if heading_path else ""
        if not clean_body:
            # Skip empty headings that carry no content when followed by subsections
            continue

        full_section = f"{prefix}{clean_body}" if prefix else clean_body
        if len(full_section) <= max_chars:
            chunks.append(
                DocumentChunk(
                    chunk_index=len(chunks),
                    heading=heading_path,
                    chunk_text=full_section,
                    source_modality=source_modality,
                )
            )
            continue

        budget = max(max_chars - len(prefix), 100)
        for part in _split_oversized_text(
            clean_body,
            max_chars=budget,
            overlap_chars=overlap_chars,
        ):
            text = f"{prefix}{part}" if prefix else part
            chunks.append(
                DocumentChunk(
                    chunk_index=len(chunks),
                    heading=heading_path,
                    chunk_text=text,
                    source_modality=source_modality,
                )
            )

    return chunks


def _split_into_sections(
    content: str,
    *,
    default_title: str = "",
) -> list[tuple[str, str]]:
    """Return ordered `(heading_breadcrumb, section_body)` pairs."""
    lines = content.splitlines()
    heading_stack: list[tuple[int, str]] = []
    if default_title.strip():
        heading_stack.append((0, default_title.strip()))

    sections: list[tuple[str, str]] = []
    buffer: list[str] = []
    in_fence = False
    fence_marker = ""

    def _current_breadcrumb() -> str:
        return " > ".join(title for _, title in heading_stack)

    def _flush() -> None:
        if buffer:
            sections.append((_current_breadcrumb(), "\n".join(buffer)))
            buffer.clear()

    for line in lines:
        fence_match = _FENCE_RE.match(line)
        if fence_match:
            marker = fence_match.group(1)
            if not in_fence:
                in_fence = True
                fence_marker = marker[0]
            elif marker[0] == fence_marker and len(marker) >= 3:
                in_fence = False
                fence_marker = ""
            buffer.append(line)
            continue

        if not in_fence:
            heading_match = _HEADING_RE.match(line)
            if heading_match:
                _flush()
                level = len(heading_match.group(1))
                title = heading_match.group(2).strip()
                while heading_stack and heading_stack[-1][0] >= level:
                    heading_stack.pop()
                heading_stack.append((level, title))
                continue

        buffer.append(line)

    _flush()
    return sections


def _split_oversized_text(
    text: str,
    *,
    max_chars: int,
    overlap_chars: int,
) -> list[str]:
    """Split a long section on paragraph boundaries with optional tail overlap."""
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    if not paragraphs:
        return [text[:max_chars]]

    parts: list[str] = []
    current: list[str] = []
    current_len = 0

    for para in paragraphs:
        if len(para) > max_chars:
            if current:
                parts.append("\n\n".join(current))
                current.clear()
                current_len = 0
            parts.extend(_hard_split(para, max_chars=max_chars, overlap_chars=overlap_chars))
            continue

        added = len(para) + (2 if current else 0)
        if current and current_len + added > max_chars:
            joined = "\n\n".join(current)
            parts.append(joined)
            if overlap_chars > 0:
                tail = joined[-overlap_chars:].strip()
                current = [tail] if tail else []
                current_len = len(tail)
            else:
                current.clear()
                current_len = 0

        current.append(para)
        current_len += len(para) + (2 if len(current) > 1 else 0)

    if current:
        parts.append("\n\n".join(current))
    return parts


def _hard_split(text: str, *, max_chars: int, overlap_chars: int) -> list[str]:
    step = max(max_chars - overlap_chars, max_chars // 2, 1)
    slices: list[str] = []
    start = 0
    while start < len(text):
        chunk = text[start : start + max_chars].strip()
        if chunk:
            slices.append(chunk)
        if start + max_chars >= len(text):
            break
        start += step
    return slices
