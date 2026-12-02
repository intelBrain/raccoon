import assert from "node:assert/strict";
import test from "node:test";
import { hasCompletedBio } from "./profile-policy.ts";

test("a completed bio has at least 40 non-padding characters", () => {
  assert.equal(hasCompletedBio("x".repeat(39)), false);
  assert.equal(hasCompletedBio("x".repeat(40)), true);
  assert.equal(hasCompletedBio(`  ${"x".repeat(40)}  `), true);
  assert.equal(hasCompletedBio("   "), false);
});
