from app.ast.java_parser import JavaASTParser

SPRING_CONTROLLER_SOURCE = """
@RestController
@RequestMapping("/api/v1/workspaces/{wsId}/docs")
public class DocumentController {

    @GetMapping
    public List<String> listDocs() {
        return List.of();
    }

    @PostMapping(path = "/generate")
    public String generate(String body) {
        return body;
    }

    @PutMapping("/{docId}")
    public void update(String docId) {}

    @DeleteMapping(value = {"/{docId}", "/legacy/{docId}"})
    public void remove(String docId) {}

    @PatchMapping("/{docId}/status")
    public void patchStatus(String docId) {}

    @RequestMapping(value = "/search", method = {RequestMethod.GET, RequestMethod.POST})
    public String search(String query) {
        return query;
    }

    private String helperOnly() {
        return "not-an-endpoint";
    }
}
"""

JAXRS_RESOURCE_SOURCE = """
@Path("/jaxrs/items")
public class ItemResource {
    @GET
    @Path("/{id}")
    public String getItem(String id) {
        return id;
    }

    @POST
    public String createItem(String body) {
        return body;
    }
}
"""


def test_java_extracts_spring_endpoints_accurately() -> None:
    result = JavaASTParser().parse(SPRING_CONTROLLER_SOURCE)
    routes = [(ep.http_method, ep.path, ep.name) for ep in result.endpoints]

    assert routes == [
        ("GET", "/api/v1/workspaces/{wsId}/docs", "listDocs"),
        ("POST", "/api/v1/workspaces/{wsId}/docs/generate", "generate"),
        ("PUT", "/api/v1/workspaces/{wsId}/docs/{docId}", "update"),
        ("DELETE", "/api/v1/workspaces/{wsId}/docs/{docId}", "remove"),
        ("DELETE", "/api/v1/workspaces/{wsId}/docs/legacy/{docId}", "remove"),
        ("PATCH", "/api/v1/workspaces/{wsId}/docs/{docId}/status", "patchStatus"),
        ("GET", "/api/v1/workspaces/{wsId}/docs/search", "search"),
        ("POST", "/api/v1/workspaces/{wsId}/docs/search", "search"),
    ]
    assert all(ep.name != "helperOnly" for ep in result.endpoints)


def test_java_extracts_jaxrs_endpoints() -> None:
    result = JavaASTParser().parse(JAXRS_RESOURCE_SOURCE)
    routes = [(ep.http_method, ep.path, ep.name) for ep in result.endpoints]

    assert routes == [
        ("GET", "/jaxrs/items/{id}", "getItem"),
        ("POST", "/jaxrs/items", "createItem"),
    ]
