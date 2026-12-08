import assert from "node:assert/strict";
import test from "node:test";
import { feeIsWithPlatform, nextFeeStatus } from "./direct-connect-escrow-policy.ts";

test("a Direct Connect fee reaches the platform account only after payment, confirmation, and talent release", () => {
  assert.equal(nextFeeStatus("pending_payment", "pay"), "awaiting_confirmation");
  assert.equal(nextFeeStatus("awaiting_confirmation", "confirm"), "awaiting_release");
  assert.equal(nextFeeStatus("awaiting_release", "release"), "held");
  assert.equal(nextFeeStatus("pending_payment", "release"), null);
  assert.equal(nextFeeStatus("awaiting_confirmation", "release"), null);
  assert.equal(feeIsWithPlatform("held"), true);
  assert.equal(feeIsWithPlatform("active"), true);
  assert.equal(feeIsWithPlatform("awaiting_release"), false);
});
