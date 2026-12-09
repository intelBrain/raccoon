import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { sanitizeClick, sanitizeView } from "@/lib/audit-click";
import { prisma } from "@/lib/db";
import { hasSameOrigin } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid click trace." }, { status: 400 });
  }
  const payload = body && typeof body === "object" ? body as { path?: unknown; label?: unknown; kind?: unknown } : null;
  const record = payload?.kind === "view" ? sanitizeView(payload ?? {}) : payload ? sanitizeClick(payload) : null;
  if (!record) return NextResponse.json({ ignored: true }, { status: 202 });
  const user = await currentUser();
  try {
    await prisma.auditLog.create({
      data: {
        action: record.kind === "view" ? "ui.view" : "ui.click",
        entity: "Navigation",
        entityId: record.path,
        userId: user?.id,
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
        metadata: JSON.stringify({ label: record.label }),
      },
    });
  } catch (error) {
    console.error("Could not record a click trace:", error);
    return NextResponse.json({ error: "Click trace unavailable." }, { status: 503 });
  }
  return NextResponse.json({ recorded: true }, { headers: { "Cache-Control": "no-store" } });
}
