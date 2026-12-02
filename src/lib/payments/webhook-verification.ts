import Stripe from "stripe";

const webhookVerifier = new Stripe("sk_test_webhook_verification");

export function verifyStripeWebhookEvent(payload: string, signature: string, secret: string) {
  return webhookVerifier.webhooks.constructEvent(payload, signature, secret);
}