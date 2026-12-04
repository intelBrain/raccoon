import { NextRequest, NextResponse } from "next/server";
import { failPaystackPayment, fulfillPaystackPayment } from "@/lib/connections";
import { parsePaystackEvent, verifyPaystackSignature } from "@/lib/payments/paystack";
import { applyProjectPaystackEvent } from "@/lib/projects";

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
  try {
    const projectPhase = await applyProjectPaystackEvent(event);
    if (projectPhase !== "ignored") {
      return NextResponse.json({ phase: projectPhase }, { headers: { "Cache-Control": "no-store" } });
    }
    const phase = event.status === "success"
      ? await fulfillPaystackPayment(event)
      : await failPaystackPayment(event.reference);
    return NextResponse.json({ phase }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Paystack webhook could not be applied:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Webhook could not be applied." }, { status: 409 });
  }
}
