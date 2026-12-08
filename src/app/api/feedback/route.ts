import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { saveRating } from "@/lib/platform-feedback";
import { inspectRating } from "@/lib/rate-us";
import { hasSameOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const user = await currentUser();
  if (!user || (user.role !== "seeker" && user.role !== "employer")) {
    return NextResponse.json({ error: "Sign in with a talent or business account." }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const record = body && typeof body === "object" ? body as { stars?: unknown; quote?: unknown } : {};
  const inspected = inspectRating(record.stars, record.quote);
  if ("error" in inspected) return NextResponse.json({ error: inspected.error }, { status: 400 });
  const saved = await saveRating({
    userId: user.id,
    role: user.role === "employer" ? "business" : "talent",
    stars: inspected.stars,
    quote: inspected.quote,
  });
  return NextResponse.json({ stars: saved.stars }, { headers: { "Cache-Control": "no-store" } });
}
