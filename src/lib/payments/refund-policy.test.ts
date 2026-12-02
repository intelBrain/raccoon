import assert from "node:assert/strict";
import test from "node:test";
import { paymentStatusAfterRefund, parseProviderRefundStatus } from "./refund-policy.ts";

test("refund states preserve the original successful payment when a refund is not complete", () => {
  assert.equal(paymentStatusAfterRefund("succeeded"), "refunded");
  assert.equal(paymentStatusAfterRefund("pending"), "refund_pending");
  assert.equal(paymentStatusAfterRefund("requires_action"), "refund_pending");
  assert.equal(paymentStatusAfterRefund("failed"), "succeeded");
  assert.equal(paymentStatusAfterRefund("canceled"), "succeeded");
});

test("unknown provider refund states are not mapped to successful payments", () => {
  assert.equal(parseProviderRefundStatus("succeeded"), "succeeded");
  assert.equal(parseProviderRefundStatus(null), null);
  assert.equal(parseProviderRefundStatus("unknown"), null);
});
