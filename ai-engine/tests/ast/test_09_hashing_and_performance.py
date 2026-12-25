from app.ast.java_parser import JavaASTParser
from app.ast.python_parser import PythonASTParser


def _generate_java_500_lines() -> str:
    lines = ["package com.livingdocs.bench;", "", "@RestController", '@RequestMapping("/api/v1")']
    lines.append("public class BenchController {")
    idx = 0
    while len(lines) < 510:
        lines.extend(
            [
                f'    @GetMapping("/item-{idx}")',
                f"    public String getItem{idx}(String id) {{",
                f"        // comment for item {idx}",
                '        String prefix = "item-";',
                "        return prefix + id;",
                "    }",
                "",
            ]
        )
        idx += 1
    lines.append("}")
    return "\n".join(lines)


def _generate_python_500_lines() -> str:
    lines = ["from fastapi import APIRouter", 'router = APIRouter(prefix="/api/v1")', ""]
    idx = 0
    while len(lines) < 510:
        lines.extend(
            [
                f'@router.get("/item-{idx}")',
                f"async def get_item_{idx}(item_id: str) -> dict:",
                f"    # comment for item {idx}",
                '    tag = "item"',
                '    return {"tag": tag, "id": item_id}',
                "",
            ]
        )
        idx += 1
    return "\n".join(lines)


def test_signature_hash_and_body_hash_semantics() -> None:
    py_parser = PythonASTParser()
    base = """
def calc(x: int) -> int:
    return x + 1
"""
    comment_only = """
def calc(x: int) -> int:
    # harmless comment edit
    return x   +   1
"""
    body_changed = """
def calc(x: int) -> int:
    return x + 2
"""
    sig_changed = """
def calc(x: float) -> float:
    return x + 1
"""
    r_base = py_parser.parse(base).methods[0]
    r_comment = py_parser.parse(comment_only).methods[0]
    r_body = py_parser.parse(body_changed).methods[0]
    r_sig = py_parser.parse(sig_changed).methods[0]

    assert r_base.signature_hash == r_comment.signature_hash
    assert r_base.body_hash == r_comment.body_hash
    assert r_base.signature_hash == r_body.signature_hash
    assert r_base.body_hash != r_body.body_hash
    assert r_base.signature_hash != r_sig.signature_hash
    assert len(r_base.signature_hash) == 64
    assert len(r_base.body_hash) == 64


def test_endpoint_signature_hash_changes_when_route_changes() -> None:
    java_parser = JavaASTParser()
    src_a = '@RestController public class C { @GetMapping("/a") public void run() {} }'
    src_b = '@RestController public class C { @GetMapping("/b") public void run() {} }'

    res_a = java_parser.parse(src_a)
    res_b = java_parser.parse(src_b)

    assert res_a.methods[0].signature_hash == res_b.methods[0].signature_hash
    assert res_a.endpoints[0].signature_hash != res_b.endpoints[0].signature_hash
    assert res_a.endpoints[0].body_hash == res_b.endpoints[0].body_hash


def test_500_lines_parse_under_100ms_cpu_zero_vram() -> None:
    java_src = _generate_java_500_lines()
    python_src = _generate_python_500_lines()

    java_res = JavaASTParser().parse(java_src)
    py_res = PythonASTParser().parse(python_src)

    assert java_res.line_count >= 500
    assert java_res.parse_time_ms < 100.0
    assert java_res.device == "cpu"
    assert java_res.vram_mb == 0.0
    assert len(java_res.endpoints) >= 70

    assert py_res.line_count >= 500
    assert py_res.parse_time_ms < 100.0
    assert py_res.device == "cpu"
    assert py_res.vram_mb == 0.0
    assert len(py_res.endpoints) >= 80
