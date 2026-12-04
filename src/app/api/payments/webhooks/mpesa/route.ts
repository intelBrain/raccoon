import { NextRequest, NextResponse } from "next/server";
import { advanceMpesaWebhook } from "@/lib/connections";
import { parseMpesaWebhook, verifyMpesaWebhookSignature } from "@/lib/payments/mpesa-webhook";

export async function POST(request: NextRequest) {
  const secret = process.env.MPESA_WEBHOOK_SECRET ?? "";
  const raw = await request.text();
  if (!verifyMpesaWebhookSignature(raw, request.headers.get("x-mpesa-signature"), secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }
  let event;
  try {
    event = parseMpesaWebhook(JSON.parse(raw));
  } catch {
    event = null;
  }
  if (!event) return NextResponse.json({ error: "Invalid webhook event." }, { status: 400 });
  try {
    const phase = await advanceMpesaWebhook(event);
    return NextResponse.json({ phase }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("M-Pesa webhook could not be applied:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Webhook could not be applied." }, { status: 409 });
  }
}
