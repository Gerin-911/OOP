from app.ast.java_parser import JavaASTParser

JAVA_METHODS_SOURCE = """
public class DocProcessor {
    private final String prefix;

    public DocProcessor(String prefix) {
        this.prefix = prefix;
    }

    public String render(String title) {
        return prefix + title;
    }

    public String render(String title, int version) throws IllegalArgumentException {
        if (version < 1) {
            throw new IllegalArgumentException("bad version");
        }
        return prefix + title + "-v" + version;
    }

    public static <T> java.util.List<T> wrap(T value) {
        return java.util.List.of(value);
    }
}
"""


def test_java_extracts_constructors_overloads_and_generics() -> None:
    result = JavaASTParser().parse(JAVA_METHODS_SOURCE)

    assert len(result.classes) == 1
    assert len(result.methods) == 4
    assert result.endpoints == []

    ctor = result.methods[0]
    assert ctor.kind == "constructor"
    assert ctor.qualified_name == "DocProcessor.DocProcessor"
    assert ctor.parameters == ["String prefix"]

    render_1, render_2, wrap = result.methods[1:]
    assert render_1.name == "render"
    assert render_1.parameters == ["String title"]
    assert render_1.return_type == "String"

    assert render_2.name == "render"
    assert render_2.parameters == ["String title", "int version"]
    assert "throws IllegalArgumentException" in render_2.signature
    assert render_1.signature_hash != render_2.signature_hash

    assert wrap.name == "wrap"
    assert wrap.return_type == "java.util.List<T>"
