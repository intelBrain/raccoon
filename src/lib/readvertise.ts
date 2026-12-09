import { Prisma } from "@prisma/client";
import { audit, isPlatformAdmin } from "./auth";
import { prisma } from "./db";
import { notifyMatchingAlerts } from "./job-alerts";
import { slugify } from "./jobs";
import { canReadvertiseJob, canReadvertiseProject } from "./listing-visibility";

type Actor = { id: string; role: string; department?: string | null };

export class ReadvertiseError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function canManage(actor: Actor, ownerId: string) {
  return actor.id === ownerId || isPlatformAdmin(actor);
}

async function uniqueJobSlug(title: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const slug = slugify(title);
    const existing = await prisma.job.findUnique({ where: { slug }, select: { id: true } });
    if (!existing) return slug;
  }
  return slugify(title);
}

async function uniqueProjectSlug(title: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const slug = slugify(title);
    const existing = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
    if (!existing) return slug;
  }
  return slugify(title);
}

export async function closeAwardedJob(jobId: string, actorId: string) {
  const updated = await prisma.job.updateMany({
    where: { id: jobId, deletedAt: null, status: "open", applications: { some: { stage: "hired" } } },
    data: { status: "closed" },
  });
  if (updated.count === 1) {
    await audit("job.closed", "Job", jobId, actorId, { reason: "hired" });
  }
}

export async function readvertiseJob(actor: Actor, jobId: string) {
  if (actor.role !== "employer" && !isPlatformAdmin(actor)) {
    throw new ReadvertiseError("Only the business that posted this role can advertise it again.", 403);
  }
  const job = await prisma.job.findFirst({
    where: { id: jobId, deletedAt: null },
    include: { applications: { where: { stage: "hired" }, select: { id: true }, take: 1 } },
  });
  if (!job || !canManage(actor, job.employerId)) {
    throw new ReadvertiseError("That role was not found.", 404);
  }
  if (!canReadvertiseJob({ status: job.status, deletedAt: job.deletedAt, hired: job.applications.length > 0 })) {
    throw new ReadvertiseError("This role is already on the public listing.", 409);
  }
  const created = await prisma.job.create({
    data: {
      employerId: job.employerId,
      title: job.title,
      slug: await uniqueJobSlug(job.title),
      descriptionMd: job.descriptionMd,
      skills: job.skills,
      location: job.location,
      remote: job.remote,
      jobType: job.jobType,
      experienceLevel: job.experienceLevel,
      responseHours: job.responseHours,
      openToFirstProject: job.openToFirstProject,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      currency: job.currency,
      benefits: job.benefits,
      companySize: job.companySize,
      screeningJson: job.screeningJson,
      source: job.source,
      sourceUrl: job.sourceUrl,
      status: "open",
      views: 0,
    },
  });
  await audit("job.readvertise", "Job", created.id, actor.id, { sourceId: job.id });
  await notifyMatchingAlerts([created.id]).catch(() => undefined);
  return created;
}

export async function readvertiseProject(actor: Actor, projectId: string) {
  if (actor.role !== "employer" && !isPlatformAdmin(actor)) {
    throw new ReadvertiseError("Only the business that posted this project can advertise it again.", 403);
  }
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || !canManage(actor, project.employerId)) {
    throw new ReadvertiseError("That project was not found.", 404);
  }
  if (!canReadvertiseProject(project)) {
    throw new ReadvertiseError("This project is already on the public listing.", 409);
  }
  let created = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      created = await prisma.project.create({
        data: {
          employerId: project.employerId,
          title: project.title,
          slug: await uniqueProjectSlug(project.title),
          deliverables: project.deliverables,
          skills: project.skills,
          timeline: project.timeline,
          responseHours: project.responseHours,
          budgetMinor: project.budgetMinor,
          budgetMinMinor: project.budgetMinMinor,
          budgetMaxMinor: project.budgetMaxMinor,
          currency: project.currency,
          deadlineAt: project.deadlineAt,
          status: "open",
          teamSize: project.teamSize,
          paymentSplit: project.paymentSplit,
          experienceFit: project.experienceFit,
          showTeamNames: project.showTeamNames,
        },
      });
      break;
    } catch (error) {
      if (attempt === 1 || !(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    }
  }
  if (!created) throw new ReadvertiseError("The project could not be advertised again.", 500);
  await audit("project.readvertise", "Project", created.id, actor.id, { sourceId: project.id });
  return created;
}
