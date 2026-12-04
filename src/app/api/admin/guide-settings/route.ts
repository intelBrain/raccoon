import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { inspectGuidePairs } from "@/lib/guide-match";
import { saveGuidePairs } from "@/lib/guide-store";
import { hasSameOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  let actor: Awaited<ReturnType<typeof requirePermission>>;
  try {
    actor = await requirePermission("guide:edit");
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
  if (!body || typeof body !== "object" || Array.isArray(body) || !("pairs" in body)) {
    return NextResponse.json({ error: "Send the Raccoon guide questions and answers." }, { status: 400 });
  }
  const inspected = inspectGuidePairs((body as { pairs?: unknown }).pairs);
  if ("error" in inspected) {
    return NextResponse.json({ error: inspected.error }, { status: 400 });
  }
  const pairs = await saveGuidePairs(inspected.pairs, actor.id);
  return NextResponse.json({ pairs }, { headers: { "Cache-Control": "no-store" } });
}
