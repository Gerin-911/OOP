from app.ast.java_parser import JavaASTParser

JAVA_TYPES_SOURCE = """
package com.livingdocs.demo;

public class WorkspaceService {
    public static class AuditEntry {
        public String message;
    }

    public interface Hook {
        void run();
    }
}

public enum ReviewStatus {
    DRAFT,
    PENDING_MANAGER,
    PUBLISHED
}

public record DocumentDto(String id, String title) {}
"""


def test_java_extracts_classes_interfaces_enums_records_and_nested() -> None:
    result = JavaASTParser().parse(JAVA_TYPES_SOURCE, file_path="WorkspaceService.java")

    assert result.language == "java"
    assert result.has_syntax_errors is False

    by_qname = {c.qualified_name: c for c in result.classes}
    assert set(by_qname) == {
        "WorkspaceService",
        "WorkspaceService.AuditEntry",
        "WorkspaceService.Hook",
        "ReviewStatus",
        "DocumentDto",
    }
    assert by_qname["WorkspaceService"].kind == "class"
    assert by_qname["WorkspaceService.AuditEntry"].kind == "class"
    assert by_qname["WorkspaceService.AuditEntry"].parent_name == "WorkspaceService"
    assert by_qname["WorkspaceService.Hook"].kind == "interface"
    assert by_qname["ReviewStatus"].kind == "enum"
    assert by_qname["DocumentDto"].kind == "record"
    assert by_qname["DocumentDto"].parameters == ["String id", "String title"]
