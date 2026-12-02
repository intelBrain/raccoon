import assert from "node:assert/strict";
import test from "node:test";
import Stripe from "stripe";
import { verifyStripeWebhookEvent } from "./webhook-verification.ts";

const stripe = new Stripe("sk_test_webhook_verification");

function createEventPayload(timestamp: number) {
  return JSON.stringify({
    id: "evt_test_checkout",
    object: "event",
    api_version: "2025-03-31.basil",
    created: timestamp,
    data: { object: { id: "cs_test_checkout", object: "checkout.session" } },
    livemode: false,
    pending_webhooks: 1,
    request: null,
    type: "checkout.session.completed",
  });
}

test("Stripe webhook events require a valid signature over the raw payload", () => {
  const secret = "whsec_test_secret";
  const timestamp = Math.floor(Date.now() / 1000);
  const payload = createEventPayload(timestamp);
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp });

  assert.equal(verifyStripeWebhookEvent(payload, signature, secret).id, "evt_test_checkout");
  assert.throws(() => verifyStripeWebhookEvent(payload, signature, "whsec_wrong_secret"));
  assert.throws(() => verifyStripeWebhookEvent(`${payload} `, signature, secret));
});