import { NextRequest, NextResponse } from "next/server";
import { failPaystackPayment, fulfillPaystackPayment } from "@/lib/connections";
import { parsePaystackEvent, verifyPaystackSignature, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { applyProjectPaystackEvent } from "@/lib/projects";
import { activateSubscriptionPayment, failSubscriptionPayment } from "@/lib/subscription-store";

export async function POST(request: NextRequest) {
  const secret = process.env.PAYSTACK_SECRET_KEY ?? "";
  const raw = await request.text();
  if (!verifyPaystackSignature(raw, request.headers.get("x-paystack-signature"), secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }
  let event;
  try {
    event = parsePaystackEvent(JSON.parse(raw));
  } catch {
    event = null;
  }
  if (!event) return NextResponse.json({ ignored: true }, { status: 202 });
  if (event.status === "success") {
    const verified = await verifyPaystackTransaction(secret, event.reference).catch(() => null);
    if (!verified) return NextResponse.json({ error: "Payment could not be confirmed with the provider." }, { status: 503 });
    if (verified.amountMinor !== event.amountMinor || verified.currency !== event.currency) {
      return NextResponse.json({ error: "Webhook could not be applied." }, { status: 409 });
    }
  }
  try {
    const subscriptionPhase = event.status === "success"
      ? await activateSubscriptionPayment(event.reference, {
          amountMinor: event.amountMinor,
          currency: event.currency,
        })
      : await failSubscriptionPayment(event.reference);
    if (subscriptionPhase === "subscription" || subscriptionPhase === "already" || subscriptionPhase === "failed") {
      return NextResponse.json({ phase: subscriptionPhase }, { headers: { "Cache-Control": "no-store" } });
    }
    if (subscriptionPhase === "mismatch") {
      return NextResponse.json({ error: "Webhook could not be applied." }, { status: 409 });
    }
    const projectPhase = await applyProjectPaystackEvent(event);
    if (projectPhase !== "ignored") {
      return NextResponse.json({ phase: projectPhase }, { headers: { "Cache-Control": "no-store" } });
    }
    const phase = event.status === "success"
      ? await fulfillPaystackPayment(event)
      : await failPaystackPayment(event.reference);
    return NextResponse.json({ phase }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    if (message.startsWith("No matching")) return NextResponse.json({ ignored: true }, { status: 202 });
    console.error("Paystack webhook could not be applied:", message);
    return NextResponse.json({ error: "Webhook could not be applied." }, { status: 409 });
  }
}
