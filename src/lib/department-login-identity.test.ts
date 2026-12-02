import assert from "node:assert/strict";
import test from "node:test";
import { parseDepartmentLoginIdentityInput } from "./department-login-identity.ts";

test("department login email identities normalize the address and validate the department", () => {
  assert.deepEqual(parseDepartmentLoginIdentityInput({
    email: "  Staff.Member@Raccoon.example ",
    name: "  Staff Member  ",
    department: "legal",
  }), {
    email: "staff.member@raccoon.example",
    name: "Staff Member",
    department: "legal",
  });
  assert.equal(parseDepartmentLoginIdentityInput({ email: "not-an-email", name: "Staff", department: "legal" }), null);
  assert.equal(parseDepartmentLoginIdentityInput({ email: "staff@raccoon.example", name: " ", department: "legal" }), null);
  assert.equal(parseDepartmentLoginIdentityInput({ email: "staff@raccoon.example", name: "Staff", department: "unknown" }), null);
});
