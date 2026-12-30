import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ROLES, isRole, hasRequiredRole } from "../src/constants/rbac.ts";

describe("RBAC constants and helpers", () => {
  it("contains all 5 canonical roles", () => {
    assert.deepEqual([...ROLES], [
      "DEVELOPER",
      "STAFF",
      "MANAGER",
      "TECH_LEAD",
      "ADMIN",
    ]);
  });

  it("validates role strings accurately", () => {
    assert.equal(isRole("ADMIN"), true);
    assert.equal(isRole("TECH_LEAD"), true);
    assert.equal(isRole("OWNER"), false);
    assert.equal(isRole(null), false);
  });

  it("checks required role permissions", () => {
    assert.equal(hasRequiredRole("ADMIN", ["TECH_LEAD", "ADMIN"]), true);
    assert.equal(hasRequiredRole("DEVELOPER", ["TECH_LEAD", "ADMIN"]), false);
    assert.equal(hasRequiredRole(null, ["DEVELOPER"]), false);
  });
});
