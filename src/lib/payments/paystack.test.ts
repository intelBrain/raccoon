import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { parsePaystackEvent, paystackAmount, paystackCheckoutUrl, verifyPaystackSignature } from "./paystack.ts";

test("Paystack charges keep the quoted minor amount and only accept Paystack checkout links", () => {
  assert.deepEqual(paystackAmount(3000, "kes"), { amountMinor: 3000, currency: "KES" });
  assert.equal(paystackAmount(50, "USD"), null);
  assert.equal(paystackCheckoutUrl("https://checkout.paystack.com/abc"), true);
  assert.equal(paystackCheckoutUrl("https://evil.example/paystack.com"), false);
  assert.equal(paystackCheckoutUrl("http://checkout.paystack.com/abc"), false);
});

test("Paystack webhooks require the SHA-512 signature and a complete charge", () => {
  const raw = JSON.stringify({ event: "charge.success", data: { reference: "conn_1", amount: 3000, currency: "kes", status: "success" } });
  const secret = "sk_test_paystack_secret_value";
  const signature = createHmac("sha512", secret).update(raw).digest("hex");
  assert.equal(verifyPaystackSignature(raw, signature, secret), true);
  assert.equal(verifyPaystackSignature(raw, signature, `${secret}x`), false);
  assert.deepEqual(parsePaystackEvent(JSON.parse(raw)), {
    reference: "conn_1",
    amountMinor: 3000,
    currency: "KES",
    status: "success",
  });
  assert.equal(parsePaystackEvent({ event: "transfer.success", data: { reference: "conn_1", amount: 3000, currency: "KES", status: "success" } }), null);
});
