import { NextRequest, NextResponse } from "next/server";
import { audit, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { openJobWhere } from "@/lib/listing-visibility";

export const runtime = "nodejs";

function returnPath(value: FormDataEntryValue | null, fallback: string) {
  const back = String(value || "");
  if (back.startsWith("/") && !back.startsWith("//") && !back.includes("\\")) return back;
  return fallback;
}

function withSaved(path: string, value: string) {
  const [pathname, query = ""] = path.split("?");
  const hashIndex = query.indexOf("#");
  const search = hashIndex >= 0 ? query.slice(0, hashIndex) : query;
  const hash = hashIndex >= 0 ? query.slice(hashIndex) : "";
  const params = new URLSearchParams(search);
  params.set("saved", value);
  return `${pathname}?${params.toString()}${hash}`;
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  try {
    const user = await requireUser();
    if (user.role !== "seeker") return redirectToPath("/jobs?saved=talent");
    const form = await request.formData();
    const jobId = String(form.get("jobId") || "").trim();
    if (!jobId) return redirectToPath("/jobs?saved=missing");
    if (form.get("remove") === "1") {
      await prisma.savedJob.deleteMany({ where: { userId: user.id, jobId } });
      await audit("job.unsave", "Job", jobId, user.id);
      return redirectToPath("/seeker?saved=role-removed#seeker-saved-roles");
    }
    const job = await prisma.job.findFirst({
      where: { id: jobId, ...openJobWhere },
      select: { id: true, slug: true },
    });
    if (!job) return redirectToPath("/jobs?saved=missing");
    await prisma.savedJob.upsert({
      where: { userId_jobId: { userId: user.id, jobId: job.id } },
      create: { userId: user.id, jobId: job.id },
      update: {},
    });
    await audit("job.save", "Job", job.id, user.id);
    const back = returnPath(form.get("back"), `/jobs/${job.slug}`);
    return redirectToPath(withSaved(back, "role"));
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    }
    return NextResponse.json({ error: "The role could not be saved." }, { status: 500 });
  }
}
