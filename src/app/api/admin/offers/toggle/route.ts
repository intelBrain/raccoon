import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { hasSameOrigin } from "@/lib/request-origin";
import { isOfferId } from "@/lib/promo-settings";
import { setOfferEnabled } from "@/lib/promo";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: user ? "Forbidden" : "Unauthorized" }, { status: user ? 403 : 401 });
  }
  const attributes = { department: user.department, suspended: user.status !== "active" };
  if (!can(user.role, "site:promos", attributes) && !can(user.role, "admin:panel", attributes)) {
    return NextResponse.json({ error: "Only the platform admin or Human Resources can change offer cards." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const offer = body && typeof body === "object" && "offer" in body ? String((body as { offer?: unknown }).offer) : "";
  if (!isOfferId(offer)) {
    return NextResponse.json({ error: "Choose an offer card." }, { status: 400 });
  }
  const enabled = Boolean(body && typeof body === "object" && "enabled" in body && (body as { enabled?: unknown }).enabled === true);
  const saved = await setOfferEnabled(offer, enabled, user.id);
  return NextResponse.json({ enabled: saved.enabled, title: saved.title }, { headers: { "Cache-Control": "no-store" } });
}
