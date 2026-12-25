from app.ast.python_parser import PythonASTParser

PYTHON_NOISE_SOURCE = '''
# class FakeCommentClass:
#     @router.get("/fake-comment")
#     def nope(self): pass

"""
class FakeModuleDocstring:
    @app.post("/fake-docstring")
    def ghost(self):
        return None
"""

FAKE_SNIPPET = """
@app.delete("/fake-string")
def fake_func():
    pass
"""

@app.get("/real")
def real_handler() -> str:
    """def fake_inside_docstring(): return 0"""
    val = "# not a comment @app.post('/fake-inside-body')"
    return val + FAKE_SNIPPET
'''


def test_python_ignores_comments_docstrings_and_strings() -> None:
    result = PythonASTParser().parse(PYTHON_NOISE_SOURCE)

    assert result.classes == []
    assert [m.name for m in result.methods] == ["real_handler"]
    assert [(e.http_method, e.path) for e in result.endpoints] == [("GET", "/real")]


def test_python_body_hash_preserves_hash_symbol_inside_strings() -> None:
    parser = PythonASTParser()
    src_a = """
def build() -> str:
    return "# tag-a"
"""
    src_b = """
def build() -> str:
    return "# tag-b"
"""
    res_a = parser.parse(src_a)
    res_b = parser.parse(src_b)

    assert res_a.methods[0].signature_hash == res_b.methods[0].signature_hash
    assert res_a.methods[0].body_hash != res_b.methods[0].body_hash
