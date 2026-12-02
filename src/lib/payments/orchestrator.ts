import Stripe from "stripe";

export type PaymentMethod = "card";

export type CheckoutInput = {
  amountMinor: number;
  currency: string;
  method: PaymentMethod;
  email: string;
  reference: string;
  description: string;
  cancelPath: string;
  metadata: Record<string, string>;
};

export type CheckoutResult = {
  provider: string;
  status: "requires_action" | "sandbox";
  redirectUrl: string;
  providerRef: string;
};

export function assertCheckoutEnvironment(
  nodeEnv = process.env.NODE_ENV,
  secretKey = process.env.STRIPE_SECRET_KEY,
  webhookSecret = process.env.STRIPE_WEBHOOK_SECRET,
) {
  if (Boolean(secretKey) !== Boolean(webhookSecret)) {
    throw new Error("Stripe checkout requires both STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.");
  }
  if (nodeEnv === "production" && (!secretKey || !webhookSecret)) {
    throw new Error("Stripe card checkout is not configured for this deployment.");
  }
}

export function buildCheckoutSessionParams(
  input: CheckoutInput,
  appUrl: string,
): Stripe.Checkout.SessionCreateParams {
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("The checkout amount must be a positive whole number of minor currency units.");
  }
  if (!/^[A-Za-z]{3}$/.test(input.currency)) {
    throw new Error("The checkout currency must be a three-letter ISO currency code.");
  }
  if (!input.cancelPath.startsWith("/") || input.cancelPath.startsWith("//")) {
    throw new Error("The checkout cancellation path must be a local application path.");
  }

  const baseUrl = new URL(appUrl);
  if (baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) {
    throw new Error("APP_URL must be an origin without credentials, query, or fragment.");
  }
  const successUrl = new URL("/seeker?payment=success", baseUrl).toString();

  return {
    mode: "payment",
    allowed_payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: input.currency.toLowerCase(),
          product_data: { name: input.description },
          unit_amount: input.amountMinor,
        },
        quantity: 1,
      },
    ],
    customer_email: input.email,
    client_reference_id: input.reference,
    metadata: input.metadata,
    success_url: `${successUrl}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: new URL(input.cancelPath, baseUrl).toString(),
  };
}

export async function startCheckout(input: CheckoutInput, nodeEnv = process.env.NODE_ENV): Promise<CheckoutResult> {
  assertCheckoutEnvironment(nodeEnv);

  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secretKey && !webhookSecret) {
    if (nodeEnv === "production") {
      throw new Error("Stripe card checkout is not configured for this deployment.");
    }
    return {
      provider: "stripe_sandbox",
      status: "sandbox",
      redirectUrl: `/pay/sandbox?ref=${encodeURIComponent(input.reference)}&method=card`,
      providerRef: `sandbox_card_${input.reference}`,
    };
  }
  if (!secretKey || !webhookSecret) {
    throw new Error("Stripe checkout requires both STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.");
  }

  const appUrl = process.env.APP_URL ?? (nodeEnv === "production" ? "" : "http://127.0.0.1:3000");
  let baseUrl: URL;
  try {
    baseUrl = new URL(appUrl);
  } catch {
    throw new Error("APP_URL must be set to the public application URL before enabling Stripe checkout.");
  }
  if (nodeEnv === "production" && baseUrl.protocol !== "https:") {
    throw new Error("APP_URL must use HTTPS in production.");
  }

  const stripe = new Stripe(secretKey);
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create(
      buildCheckoutSessionParams(input, baseUrl.origin),
      { idempotencyKey: `raccoon-connection-${input.reference}` },
    );
  } catch (error) {
    console.error(
      "Stripe Checkout session creation failed:",
      error instanceof Error ? error.message : "Unknown Stripe error",
    );
    throw new Error("Stripe could not start card checkout. Please try again or contact support.");
  }

  if (!session.url) {
    throw new Error("Stripe did not return a hosted checkout URL.");
  }

  return {
    provider: "stripe",
    status: "requires_action",
    redirectUrl: session.url,
    providerRef: session.id,
  };
}

