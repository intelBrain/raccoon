import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { hasSameOrigin } from "@/lib/request-origin";
import { parseBlackNovemberInput } from "@/lib/promo-settings";
import { saveSeasonalOffer } from "@/lib/promo";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user || !can(user.role, "admin:panel", { department: user.department, suspended: user.status !== "active" })) {
    return NextResponse.json({ error: user ? "Only the platform admin can edit offer cards." : "Unauthorized" }, { status: user ? 403 : 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const offer = body && typeof body === "object" && "offer" in body ? String((body as { offer?: unknown }).offer) : "";
  if (offer !== "christmas" && offer !== "january") {
    return NextResponse.json({ error: "Choose the Christmas or January offer." }, { status: 400 });
  }
  const promo = parseBlackNovemberInput(body && typeof body === "object" && "promo" in body ? (body as { promo?: unknown }).promo : null);
  if (!promo) {
    return NextResponse.json({ error: "Check the title, message, prices, and an expiration within 90 days." }, { status: 400 });
  }
  const saved = await saveSeasonalOffer(offer, promo, user.id);
  return NextResponse.json({ promo: saved }, { headers: { "Cache-Control": "no-store" } });
}
