import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { parseMpesaWebhook, verifyMpesaWebhookSignature } from "./mpesa-webhook.ts";

test("M-Pesa webhooks accept only a matching signature and a complete payment event", () => {
  const raw = JSON.stringify({ connectionId: "conn_1", status: "succeeded", amountMinor: 3000, currency: "kes", receipt: "QHJ7K2L3M4" });
  const secret = "test-webhook-secret-with-32-characters";
  const signature = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  assert.equal(verifyMpesaWebhookSignature(raw, signature, secret), true);
  assert.equal(verifyMpesaWebhookSignature(raw, signature, `${secret}x`), false);
  assert.equal(verifyMpesaWebhookSignature(raw, "sha256=abcd", secret), false);
  assert.deepEqual(parseMpesaWebhook(JSON.parse(raw)), {
    connectionId: "conn_1",
    status: "succeeded",
    amountMinor: 3000,
    currency: "KES",
    receipt: "QHJ7K2L3M4",
  });
  assert.equal(parseMpesaWebhook({ connectionId: "conn_1", status: "paid", amountMinor: 3000, currency: "KES" }), null);
});
