import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermission, audit, track, isPlatformAdmin } from "@/lib/auth";
import { matchScore } from "@/lib/matching";
import { parseJson } from "@/lib/json";
import { notify } from "@/lib/notify";
import { getApplicationRequirements, isApplicationStage } from "@/lib/application-policy";
import { awardDecision } from "@/lib/award";
import { jobPayMinor } from "@/lib/direct-connect-fee-policy";
import { getDirectConnectOffer } from "@/lib/direct-connect-fee";
import { openSuccessFee } from "@/lib/success-fee";
import { closeAwardedJob } from "@/lib/readvertise";
import { getSubscriptionProgram, readSubscriptionAccess } from "@/lib/subscription-store";
import { hasCompletedBio } from "@/lib/profile-policy";
import { redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  const user = await requirePermission("applications:create");
  if (user.role !== "seeker") {
    return NextResponse.json({ error: "Only job seekers can apply to a job." }, { status: 403 });
  }
  const form = await request.formData();
  const jobId = String(form.get("jobId") || "");
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job || job.deletedAt) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  const hired = await prisma.application.findFirst({ where: { jobId: job.id, stage: "hired" }, select: { id: true } });
  if (job.status !== "open" || hired) {
    return NextResponse.json({ error: "This job is no longer accepting applications." }, { status: 409 });
  }
  const [directConnect, program, access] = await Promise.all([
    getDirectConnectOffer(),
    getSubscriptionProgram(),
    readSubscriptionAccess(user.id),
  ]);
  const paidConnection = await prisma.connection.findFirst({
    where: {
      seekerId: user.id,
      jobId: job.id,
      paidAt: { not: null },
      status: { in: ["held", "active", "hired"] },
    },
    select: { id: true },
  });
  if (directConnect.enabled && !program.enabled && !paidConnection) {
    return redirectToPath(`/jobs/${job.slug}?apply=connection-required`);
  }
  if (program.enabled && !directConnect.enabled && !access.allow) {
    return redirectToPath(`/pricing?error=${encodeURIComponent(access.reason || "A subscription is required while Direct Connect is off.")}`);
  }
  const requirements = getApplicationRequirements({
    hasCompletedBio: hasCompletedBio(user.seeker?.bio),
    hasUploadedCv: Boolean(user.seeker?.resumePath),
    hasPaidConnection: !directConnect.enabled || Boolean(paidConnection),
  });
  if (requirements.length > 0) {
    return redirectToPath(`/jobs/${job.slug}?apply=${requirements[0]}-required`);
  }
  const strengths = [1, 2, 3].map((number) => {
    const value = form.get(`strength${number}`);
    return typeof value === "string" ? value.trim() : "";
  });
  if (strengths.some((value) => value.length < 10 || value.length > 280)) {
    return redirectToPath(`/jobs/${job.slug}?apply=points-required`);
  }
  const coverLetterValue = form.get("coverLetter");
  const coverLetter = typeof coverLetterValue === "string" ? coverLetterValue.trim().slice(0, 4000) : "";
  const skills = parseJson<string[]>(user.seeker?.skills ?? "[]", []);
  const storedResume = await prisma.seekerProfile.findUnique({ where: { userId: user.id }, select: { resumeText: true } });
  const rankScore = Math.min(99, matchScore(skills, parseJson<string[]>(job.skills, []), storedResume?.resumeText ?? "") + (paidConnection && directConnect.enabled ? 15 : 0));
  const application = await prisma.application.upsert({
    where: { jobId_seekerId: { jobId, seekerId: user.id } },
    update: {
      coverLetter,
      answersJson: JSON.stringify({ whyMe: strengths }),
    },
    create: {
      jobId,
      seekerId: user.id,
      coverLetter,
      answersJson: JSON.stringify({ whyMe: strengths }),
      rankScore,
      stage: "applied",
    },
  });
  await notify(job.employerId, "New application", `${user.name} applied to ${job.title}.`, "email");
  await notify(user.id, "Application submitted", `Your application to ${job.title} was submitted.`, "email");
  await audit("application.create", "Application", application.id, user.id);
  await track("apply", user.id, { jobId });
  return redirectToPath("/seeker?applied=1");
}

export async function PATCH(request: NextRequest) {
  const user = await requirePermission("applications:manage");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "An application and valid pipeline stage are required." }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  if (typeof input.id !== "string" || !input.id || !isApplicationStage(input.stage)) {
    return NextResponse.json({ error: "An application and valid pipeline stage are required." }, { status: 400 });
  }
  const application = await prisma.application.findUnique({
    where: { id: input.id },
    include: { job: true },
  });
  if (!application) return NextResponse.json({ error: "Application not found." }, { status: 404 });
  if (!isPlatformAdmin(user) && application.job.employerId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (input.stage === "hired" && application.stage !== "hired") {
    const decision = await awardDecision(application.seekerId, { jobId: application.jobId });
    if (!decision.allowed) {
      return NextResponse.json({ error: decision.message }, { status: 409 });
    }
  }
  const updated = await prisma.application.update({
    where: { id: input.id },
    data: { stage: input.stage },
  });
  if (input.stage === "hired" && application.stage !== "hired") {
    const paidMinor = jobPayMinor(application.job.salaryMin, application.job.salaryMax);
    if (paidMinor) {
      await openSuccessFee({
        seekerId: application.seekerId,
        employerId: application.job.employerId,
        targetKind: "job",
        targetId: application.jobId,
        label: application.job.title,
        paidMinor,
        currency: application.job.currency,
      });
    }
  }
  if (input.stage === "hired") await closeAwardedJob(application.jobId, user.id);
  await notify(application.seekerId, "Application updated", `Your application is now ${input.stage}.`, "email");
  await audit("application.stage", "Application", updated.id, user.id, { stage: input.stage });
  return NextResponse.json({ application: updated });
}
