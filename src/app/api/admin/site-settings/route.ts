import { NextRequest, NextResponse } from "next/server";
import { isPlatformAdmin, requirePermission } from "@/lib/auth";
import { hasSameOrigin } from "@/lib/request-origin";
import { parseBlackNovemberInput } from "@/lib/promo-settings";
import { saveBlackNovemberPromo } from "@/lib/promo";
import { parseSocialLinksInput } from "@/lib/social-settings";
import { saveSocialLinks } from "@/lib/social";
import { parseHomepageStats } from "@/lib/homepage-stats";
import { saveHomepageStats } from "@/lib/homepage-stats-store";
import { parseHomepageCopy, parseHomepageHeader } from "@/lib/homepage-header";
import { getHomepagePresentation, saveHomepageHeader } from "@/lib/homepage-header-store";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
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
  const socialOnly = "socialLinks" in settings && !("promo" in settings) && !("homepageStats" in settings) && !("homepageHeader" in settings);
  const permission = socialOnly ? "site:social" : "admin:panel";
  let actor: Awaited<ReturnType<typeof requirePermission>>;
  try {
    actor = await requirePermission(permission);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }
  if ("promo" in settings) {
    const promo = parseBlackNovemberInput(settings.promo);
    if (!promo) {
      return NextResponse.json({ error: "Check the promotion text, prices, and a future expiration within 90 days." }, { status: 400 });
    }
    await saveBlackNovemberPromo(promo, actor.id);
    return NextResponse.json({ promo }, { headers: { "Cache-Control": "no-store" } });
  }
  if ("socialLinks" in settings) {
    const socialLinks = parseSocialLinksInput(settings.socialLinks);
    if (!socialLinks) {
      return NextResponse.json({ error: "Enter a valid platform handle or HTTPS profile link for each social network." }, { status: 400 });
    }
    await saveSocialLinks(socialLinks, actor.id);
    return NextResponse.json({ socialLinks }, { headers: { "Cache-Control": "no-store" } });
  }
  if ("homepageStats" in settings) {
    const homepageStats = parseHomepageStats(settings.homepageStats);
    if (!homepageStats) {
      return NextResponse.json({ error: "Enter a whole number, or leave a figure blank to use the live count." }, { status: 400 });
    }
    const saved = await saveHomepageStats(homepageStats, actor.id);
    return NextResponse.json({ homepageStats: saved }, { headers: { "Cache-Control": "no-store" } });
  }
  if ("homepageHeader" in settings) {
    if (!isPlatformAdmin(actor)) {
      return NextResponse.json({ error: "Only the platform administrator can edit the homepage." }, { status: 403 });
    }
    const homepageHeader = parseHomepageHeader(settings.homepageHeader);
    if (!homepageHeader) {
      return NextResponse.json({ error: "Enter a plain-text homepage header of 120 characters or fewer, or leave it blank to use the default sentence." }, { status: 400 });
    }
    const headerRecord = settings.homepageHeader;
    const postedCopy = headerRecord && typeof headerRecord === "object" && !Array.isArray(headerRecord) && "copy" in headerRecord;
    const homepageCopy = postedCopy ? parseHomepageCopy(headerRecord) : (await getHomepagePresentation()).copy;
    if (!homepageCopy) {
      return NextResponse.json({ error: "Enter plain text for each homepage line, or leave a line blank to use the default. HTML is not accepted." }, { status: 400 });
    }
    const saved = await saveHomepageHeader(homepageHeader, homepageCopy, actor.id);
    return NextResponse.json({ homepageHeader: saved.header, homepageCopy: saved.copy }, { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ error: "No supported site setting was provided." }, { status: 400 });
}
