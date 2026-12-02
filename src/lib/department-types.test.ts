import assert from "node:assert/strict";
import test from "node:test";
import { canAccessDepartment, DEPARTMENTS, isDepartmentId } from "./department-types.ts";

test("department directory contains Finance, Human Resources, Legal, Accounting, and IT", () => {
  assert.deepEqual(DEPARTMENTS.map((department) => department.id), [
    "finance",
    "human-resources",
    "legal",
    "accounting",
    "it",
  ]);
  assert.equal(isDepartmentId("finance"), true);
  assert.equal(isDepartmentId("legal"), true);
  assert.equal(isDepartmentId("ceo-office"), false);
  assert.equal(isDepartmentId("unknown"), false);
});

test("platform admins have cross-department access while scoped admins stay in their department", () => {
  for (const department of DEPARTMENTS) {
    assert.equal(canAccessDepartment(null, department.id), true);
    assert.equal(canAccessDepartment(undefined, department.id), true);
  }
  assert.equal(canAccessDepartment("human-resources", "human-resources"), true);
  assert.equal(canAccessDepartment("human-resources", "finance"), false);
});
