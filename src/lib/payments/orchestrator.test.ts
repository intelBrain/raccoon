import assert from "node:assert/strict";
import test from "node:test";
import {
  assertCheckoutEnvironment,
  buildCheckoutSessionParams,
  startCheckout,
} from "./orchestrator.ts";

// Never use a developer's real credentials; startCheckout would otherwise reach Stripe.
process.env.STRIPE_SECRET_KEY = "";
process.env.STRIPE_WEBHOOK_SECRET = "";

const checkout = {
  amountMinor: 2500,
  currency: "KES",
  method: "card" as const,
  email: "seeker@example.com",
  reference: "connection-test",
  description: "Test connection",
  cancelPath: "/jobs/test-role?payment=cancelled",
  metadata: { connectionId: "connection-test", userId: "seeker-test" },
};

test("online checkout fails closed in production", async () => {
  assert.throws(
    () => assertCheckoutEnvironment("production", undefined, undefined),
    /not configured for this deployment/,
  );
  await assert.rejects(startCheckout(checkout, "production"), /not configured for this deployment/);
});

test("unconfigured online checkout is explicitly sandbox-only outside production", async () => {
  const result = await startCheckout(checkout, "development");
  assert.equal(result.provider, "stripe_sandbox");
  assert.equal(result.status, "sandbox");
  assert.equal(result.redirectUrl?.startsWith("/pay/sandbox?"), true);
});

test("incomplete provider setup cannot start checkout even in development", () => {
  for (const [key, webhook] of [["sk_test_fixture", ""], ["", "whsec_fixture"]]) {
    assert.throws(() => assertCheckoutEnvironment("development", key, webhook), /requires both/);
  }
});

test("Stripe Checkout is restricted to cards and uses server-priced amounts", () => {
  const params = buildCheckoutSessionParams(checkout, "https://raccoon.example");

  assert.deepEqual(params.allowed_payment_method_types, ["card"]);
  assert.equal(params.line_items?.[0].price_data?.unit_amount, 2500);
  assert.equal(params.line_items?.[0].price_data?.currency, "kes");
  assert.equal(params.client_reference_id, "connection-test");
  assert.equal(params.cancel_url, "https://raccoon.example/jobs/test-role?payment=cancelled");
  assert.equal(params.success_url, "https://raccoon.example/seeker?payment=success&session_id={CHECKOUT_SESSION_ID}");
});

test("Stripe checkout rejects unsafe return paths and invalid amounts", () => {
  assert.throws(
    () => buildCheckoutSessionParams({ ...checkout, cancelPath: "//attacker.example" }, "https://raccoon.example"),
    /local application path/,
  );
  assert.throws(
    () => buildCheckoutSessionParams({ ...checkout, amountMinor: 0 }, "https://raccoon.example"),
    /positive whole number/,
  );
});
