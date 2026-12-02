import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { hasSameOrigin } from "@/lib/request-origin";
import { parseBlackNovemberInput } from "@/lib/promo-settings";
import { saveBlackNovemberPromo } from "@/lib/promo";
import { parseSocialLinksInput } from "@/lib/social-settings";
import { saveSocialLinks } from "@/lib/social";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  let admin: Awaited<ReturnType<typeof requirePermission>>;
  try {
    admin = await requirePermission("admin:panel");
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
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "No supported site setting was provided." }, { status: 400 });
  }
  const settings = body as Record<string, unknown>;
  if ("promo" in settings) {
    const promo = parseBlackNovemberInput(settings.promo);
    if (!promo) {
      return NextResponse.json({ error: "Check the promotion text, prices, and a future expiration within 90 days." }, { status: 400 });
    }
    await saveBlackNovemberPromo(promo, admin.id);
    return NextResponse.json({ promo }, { headers: { "Cache-Control": "no-store" } });
  }
  if ("socialLinks" in settings) {
    const socialLinks = parseSocialLinksInput(settings.socialLinks);
    if (!socialLinks) {
      return NextResponse.json({ error: "Enter a valid platform handle or HTTPS profile link for each social network." }, { status: 400 });
    }
    await saveSocialLinks(socialLinks, admin.id);
    return NextResponse.json({ socialLinks }, { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ error: "No supported site setting was provided." }, { status: 400 });
}
