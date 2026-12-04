import { NextRequest } from "next/server";
import { requirePermission, audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  const admin = await requirePermission("admin:panel");
  const form = await request.formData();
  const key = String(form.get("key") || "");
  const enabled = String(form.get("enabled") || "0") === "1";
  await prisma.featureFlag.update({ where: { key }, data: { enabled } });
  await audit("flag.toggle", "FeatureFlag", key, admin.id, { enabled });
  return redirectToPath("/admin/settings");
}
