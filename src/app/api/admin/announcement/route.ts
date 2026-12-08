import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";
import { audit, requirePlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { safeFlash } from "@/lib/admin-control";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return redirectToPath("/admin?error=Cross-origin%20request%20rejected.");
  const form = await request.formData().catch(() => null);
  if (!form || String(form.get("confirm") || "") !== "yes") {
    return redirectToPath("/admin?error=Confirm%20the%20notice%20before%20it%20is%20saved.");
  }
  try {
    const admin = await requirePlatformAdmin("admin:panel");
    const message = String(form.get("message") || "").replace(/[\u0000-\u001F]+/g, " ").trim().slice(0, 240);
    const maintenance = String(form.get("maintenance") || "") === "1";
    const payload = JSON.stringify({ message, maintenance });
    await prisma.featureFlag.upsert({
      where: { key: "platform.notice" },
      update: { enabled: maintenance || message.length > 0, payload },
      create: { key: "platform.notice", enabled: maintenance || message.length > 0, payload },
    });
    await audit("platform.notice", "FeatureFlag", "platform.notice", admin.id, { maintenance, message });
    revalidateTag("platform-notice", { expire: 0 });
    return redirectToPath("/admin?notice=Notice%20saved.");
  } catch {
    return redirectToPath(`/admin?error=${encodeURIComponent(safeFlash("The notice could not be saved."))}`);
  }
}
