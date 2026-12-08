import { NextRequest } from "next/server";
import { audit, requirePermission } from "@/lib/auth";
import { savePathwaySettings } from "@/lib/pathways-store";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return redirectToPath("/admin/settings?error=Cross-origin%20request%20rejected.");
  const admin = await requirePermission("pathways:manage");
  const form = await request.formData();
  const settings = {
    studentPath: form.get("studentPath") === "yes",
    teamProjects: form.get("teamProjects") === "yes",
    firstJobs: form.get("firstJobs") === "yes",
    outcomeGallery: form.get("outcomeGallery") === "yes",
  };
  await savePathwaySettings(settings);
  await audit("pathways.update", "FeatureFlag", "pathways", admin.id, settings);
  const back = form.get("returnTo") === "/admin/departments/human-resources" ? "/admin/departments/human-resources" : "/admin/settings";
  return redirectToPath(`${back}?notice=Pathway%20settings%20saved.`);
}
