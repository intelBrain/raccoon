import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createJobAlert } from "@/lib/job-alerts";
import { jobsSearchPath, parseAlertQuery } from "@/lib/job-watch";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  try {
    const user = await requireUser();
    if (user.role !== "seeker") return redirectToPath("/jobs?alert=talent");
    const form = await request.formData();
    if (form.get("remove") === "1") {
      const alertId = String(form.get("alertId") || "").trim();
      if (alertId) await prisma.jobAlert.deleteMany({ where: { id: alertId, userId: user.id } });
      return redirectToPath("/seeker?saved=alert-removed#seeker-alerts");
    }
    const query = parseAlertQuery({
      q: form.get("q"),
      location: form.get("location"),
      remote: form.get("remote"),
      junior: form.get("junior"),
    });
    if (!query) return redirectToPath("/jobs?alert=invalid");
    try {
      const result = await createJobAlert(user.id, query);
      return redirectToPath(jobsSearchPath(query, { alert: result.created ? "saved" : "exists" }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("8 role alerts")) return redirectToPath(jobsSearchPath(query, { alert: "limit" }));
      throw error;
    }
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    }
    return NextResponse.json({ error: "The role alert could not be saved." }, { status: 500 });
  }
}
