import assert from "node:assert/strict";
import test from "node:test";
import { matchesFullRefund, paymentStatusAfterRefund, parseProviderRefundStatus } from "./refund-policy.ts";

test("settle only the full refund in the payment currency", () => {
  const payment = { amountMinor: 3000, currency: "USD" };
  assert.equal(matchesFullRefund({ amount: 3000, currency: "usd" }, payment), true);
  assert.equal(matchesFullRefund({ amount: 1000, currency: "usd" }, payment), false);
  assert.equal(matchesFullRefund({ amount: 3000, currency: "kes" }, payment), false);
});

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
