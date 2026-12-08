import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { reviewFeedback } from "@/lib/platform-feedback";
import { hasSameOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  let actor: Awaited<ReturnType<typeof requirePermission>>;
  try {
    actor = await requirePermission("site:feedback");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const record = body && typeof body === "object" ? body as { id?: unknown; decision?: unknown } : {};
  if (typeof record.id !== "string" || (record.decision !== "approved" && record.decision !== "declined")) {
    return NextResponse.json({ error: "Choose a post and a decision." }, { status: 400 });
  }
  const updated = await reviewFeedback(record.id, record.decision, actor.id);
  if (!updated) return NextResponse.json({ error: "That post is no longer waiting." }, { status: 404 });
  return NextResponse.json({ status: updated.status }, { headers: { "Cache-Control": "no-store" } });
}
