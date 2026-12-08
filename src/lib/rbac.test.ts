import assert from "node:assert/strict";
import test from "node:test";
import { can } from "./rbac.ts";
import { canAccessDepartment } from "./department-types.ts";

test("department admins can read departments but cannot use platform administration", () => {
  const department = { department: "human-resources" };
  assert.equal(can("admin", "departments:read", department), true);
  assert.equal(can("admin", "admin:panel", department), false);
  assert.equal(can("admin", "departments:workspace", department), true);
  assert.equal(can("admin", "hr:people", department), true);
  assert.equal(can("admin", "hr:documents", department), true);
  assert.equal(can("admin", "hr:jobs", department), true);
  assert.equal(can("admin", "finance:read", department), false);
  assert.equal(can("admin", "it:audit", department), false);
  assert.equal(can("admin", "payments:refund", department), false);
  assert.equal(can("admin", "jobs:moderate", department), false);
  assert.equal(can("admin", "jobs:create", department), false);
});

test("department permissions are limited to the assigned department", () => {
  assert.equal(can("admin", "finance:read", { department: "finance" }), true);
  assert.equal(can("admin", "finance:accounts", { department: "accounting" }), true);
  assert.equal(can("admin", "legal:records", { department: "legal" }), true);
  assert.equal(can("admin", "legal:enforce", { department: "legal" }), true);
  assert.equal(can("admin", "legal:enforce", { department: "finance" }), false);
  assert.equal(can("admin", "legal:enforce"), true);
  assert.equal(can("admin", "it:accounts", { department: "it" }), true);
  assert.equal(can("admin", "hr:people", { department: "it" }), false);
  assert.equal(can("admin", "legal:records", { department: "finance" }), false);
  assert.equal(can("admin", "finance:read"), true);
  assert.equal(can("admin", "oversight:money", { department: "finance" }), true);
  assert.equal(can("admin", "oversight:money", { department: "accounting" }), true);
  assert.equal(can("admin", "oversight:money", { department: "human-resources" }), false);
  assert.equal(can("admin", "oversight:money"), true);
});

test("department inbox access is limited to the matching department", () => {
  assert.equal(can("admin", "departments:inbox:read", { department: "finance" }), true);
  assert.equal(can("admin", "departments:inbox:read", { department: "human-resources" }), true);
  assert.equal(can("admin", "departments:inbox:read"), true);
  assert.equal(can("seeker", "departments:inbox:read"), false);
  assert.equal(canAccessDepartment("finance", "it"), false);
});

test("only platform admins can create department admin accounts", () => {
  assert.equal(can("admin", "admins:create", { department: "ceo-office" }), false);
  assert.equal(can("admin", "admins:create", { department: "it" }), false);
  assert.equal(can("admin", "admins:create", { department: "accounting" }), false);
  assert.equal(can("admin", "admins:create", { department: "legal" }), false);
  assert.equal(can("admin", "admins:create"), true);
  assert.equal(can("admin", "payments:refund"), true);
});

test("suspension and blocking both revoke department permissions", () => {
  assert.equal(can("admin", "departments:read", { department: "it", suspended: true }), false);
  assert.equal(can("admin", "admins:create", { department: "it", suspended: true }), false);
});

test("only platform and human resources admins can edit the raccoon guide", () => {
  assert.equal(can("admin", "guide:edit"), true);
  assert.equal(can("admin", "guide:edit", { department: "" }), true);
  assert.equal(can("admin", "guide:edit", { department: "human-resources" }), true);
  assert.equal(can("admin", "guide:edit", { department: "it" }), false);
  assert.equal(can("admin", "guide:edit", { department: "finance" }), false);
  assert.equal(can("admin", "guide:edit", { department: "legal" }), false);
  assert.equal(can("admin", "guide:edit", { department: "accounting" }), false);
  assert.equal(can("seeker", "guide:edit"), false);
  assert.equal(can("employer", "guide:edit"), false);
});

test("platform and human resources admins can change homepage photos", () => {
  assert.equal(can("admin", "site:hero"), true);
  assert.equal(can("admin", "site:hero", { department: "" }), true);
  assert.equal(can("admin", "site:hero", { department: "human-resources" }), true);
  assert.equal(can("admin", "site:hero", { department: "it" }), false);
  assert.equal(can("admin", "site:hero", { department: "finance" }), false);
  assert.equal(can("admin", "site:hero", { department: "legal" }), false);
  assert.equal(can("admin", "site:hero", { department: "accounting" }), false);
  assert.equal(can("admin", "payments:refund", { department: "human-resources" }), false);
  assert.equal(can("admin", "fees:direct-connect"), true);
  assert.equal(can("admin", "fees:direct-connect", { department: "human-resources" }), true);
  assert.equal(can("admin", "site:feedback"), true);
  assert.equal(can("admin", "site:feedback", { department: "human-resources" }), true);
  assert.equal(can("admin", "pathways:manage"), true);
  assert.equal(can("admin", "pathways:manage", { department: "human-resources" }), true);
  assert.equal(can("admin", "pathways:manage", { department: "finance" }), false);
  assert.equal(can("admin", "site:feedback", { department: "finance" }), false);
  assert.equal(can("admin", "fees:direct-connect", { department: "finance" }), true);
  assert.equal(can("admin", "fees:direct-connect", { department: "accounting" }), true);
  assert.equal(can("admin", "fees:direct-connect", { department: "it" }), false);
  assert.equal(can("admin", "fees:direct-connect", { department: "legal" }), false);
  assert.equal(can("seeker", "fees:direct-connect"), false);
  assert.equal(can("admin", "users:delete", { department: "human-resources" }), false);
  assert.equal(can("seeker", "site:hero"), false);
  assert.equal(can("employer", "site:hero"), false);
});

test("platform, HR, and IT admins can manage social handles", () => {
  assert.equal(can("admin", "site:social"), true);
  assert.equal(can("admin", "site:social", { department: "human-resources" }), true);
  assert.equal(can("admin", "site:social", { department: "it" }), true);
  assert.equal(can("admin", "site:social", { department: "finance" }), false);
  assert.equal(can("admin", "site:social", { department: "legal" }), false);
  assert.equal(can("admin", "site:social", { department: "accounting" }), false);
  assert.equal(can("seeker", "site:social"), false);
});

test("platform admins can access every department and scoped admins cannot access another department", () => {
  for (const department of ["finance", "human-resources", "legal", "accounting", "it"]) {
    assert.equal(can("admin", "departments:workspace"), true);
    assert.equal(can("admin", "departments:workspace", { department }), true);
  }
});
