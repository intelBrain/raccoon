import assert from "node:assert/strict";
import test from "node:test";
import {
  canPlatformAdminChangeAccountStatus,
  parseAccountStatus,
} from "./account-admin-policy.ts";

test("platform account controls can manage seeker, employer, and department accounts only", () => {
  assert.equal(canPlatformAdminChangeAccountStatus("platform", { id: "seeker", role: "seeker", department: null }), true);
  assert.equal(canPlatformAdminChangeAccountStatus("platform", { id: "employer", role: "employer", department: null }), true);
  assert.equal(canPlatformAdminChangeAccountStatus("platform", { id: "hr", role: "admin", department: "human-resources" }), true);
  assert.equal(canPlatformAdminChangeAccountStatus("platform", { id: "platform", role: "admin", department: null }), false);
  assert.equal(canPlatformAdminChangeAccountStatus("platform", { id: "another", role: "admin", department: null }), false);
  assert.equal(canPlatformAdminChangeAccountStatus("platform", { id: "unknown", role: "service", department: null }), false);
});

test("account controls accept only known status transitions", () => {
  assert.equal(parseAccountStatus("active"), "active");
  assert.equal(parseAccountStatus("suspended"), "suspended");
  assert.equal(parseAccountStatus("blocked"), "blocked");
  assert.equal(parseAccountStatus("deleted"), null);
  assert.equal(parseAccountStatus(undefined), null);
});
