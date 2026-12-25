from app.ast.java_parser import JavaASTParser

JAVA_NOISE_SOURCE = '''
// public class FakeLineComment { @GetMapping("/fake-line") public void nope() {} }

/*
 * public class FakeBlockComment {
 *     @PostMapping("/fake-block")
 *     public String ghost() { return "no"; }
 * }
 */
public class RealController {
    /**
     * @DeleteMapping("/fake-javadoc")
     * public void ignoredJavadoc() {}
     */
    private static final String FAKE_CODE =
        "public class FakeInString { @GetMapping(\\"/fake-str\\") public void x() {} }";

    private static final String FAKE_TEXT_BLOCK = """
        @RestController
        @RequestMapping("/fake-block")
        public class FakeTextBlock {
            @GetMapping("/nope")
            public String nope() { return "nope"; }
        }
        """;

    @GetMapping("/real")
    public String realEndpoint() {
        String marker = "// not a comment @PostMapping(\\"/fake-inside-body\\")";
        return marker + FAKE_CODE + FAKE_TEXT_BLOCK;
    }
}
'''


def test_java_ignores_comments_javadoc_strings_and_text_blocks() -> None:
    result = JavaASTParser().parse(JAVA_NOISE_SOURCE)

    assert [c.name for c in result.classes] == ["RealController"]
    assert [m.name for m in result.methods] == ["realEndpoint"]
    assert [(e.http_method, e.path) for e in result.endpoints] == [("GET", "/real")]


def test_java_body_hash_preserves_comment_like_string_literals() -> None:
    parser = JavaASTParser()
    src_a = """
public class Sample {
    public String run() {
        return "// keep-me-1";
    }
}
"""
    src_b = """
public class Sample {
    public String run() {
        return "// keep-me-2";
    }
}
"""
    res_a = parser.parse(src_a)
    res_b = parser.parse(src_b)

    assert res_a.methods[0].signature_hash == res_b.methods[0].signature_hash
    assert res_a.methods[0].body_hash != res_b.methods[0].body_hash
