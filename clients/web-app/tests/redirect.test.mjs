import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sanitizeNextPath, isPublicAuthPath } from "../src/lib/redirect.ts";

describe("redirect path helpers", () => {
  it("keeps safe relative paths and rejects open redirects", () => {
    assert.equal(sanitizeNextPath("/w/123/dashboard"), "/w/123/dashboard");
    assert.equal(sanitizeNextPath("https://evil.example.com"), "/workspaces");
    assert.equal(sanitizeNextPath("//evil.example.com"), "/workspaces");
    assert.equal(sanitizeNextPath("/\\evil"), "/workspaces");
    assert.equal(sanitizeNextPath("/login?foo=1"), "/workspaces");
  });

  it("identifies public auth routes", () => {
    assert.equal(isPublicAuthPath("/login"), true);
    assert.equal(isPublicAuthPath("/register"), true);
    assert.equal(isPublicAuthPath("/auth/github/callback"), true);
    assert.equal(isPublicAuthPath("/workspaces"), false);
  });
});
