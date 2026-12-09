import { audit } from "./auth";
import { prisma } from "./db";
import { notify } from "./notify";
import { getPathwaySettings } from "./pathways-store";
import { ProjectError } from "./projects";
import { openJobWhere } from "./listing-visibility";

type Actor = { id: string; role: string; name: string };

function cleanEmail(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

export async function inviteTeammate(actor: Actor, slug: string, email: unknown) {
  const pathways = await getPathwaySettings();
  if (!pathways.teamProjects) throw new ProjectError("Team projects are turned off.", 403);
  if (actor.role !== "seeker") throw new ProjectError("Only the project lead can invite a teammate.", 403);
  const address = cleanEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 160) {
    throw new ProjectError("Enter the teammate's Raccoon email.", 400);
  }
  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.acceptedSeekerId !== actor.id) throw new ProjectError("Only the project lead can invite a teammate.", 403);
  if (project.teamSize < 2) throw new ProjectError("This project is for one person.", 409);
  if (project.status === "completed" || project.status === "cancelled" || project.status === "open") {
    throw new ProjectError("Teammates can be invited after the business accepts the lead.", 409);
  }
  const person = await prisma.user.findFirst({
    where: { email: address, role: "seeker", status: "active", deletedAt: null },
    select: { id: true, name: true },
  });
  if (!person) throw new ProjectError("No active talent account uses that email.", 404);
  if (person.id === actor.id || person.id === project.employerId) {
    throw new ProjectError("Choose a different teammate.", 400);
  }
  await prisma.$transaction(async (tx) => {
    const current = await tx.project.update({
      where: { id: project.id },
      data: { updatedAt: new Date() },
      select: { id: true, status: true, teamSize: true, acceptedSeekerId: true },
    });
    if (current.acceptedSeekerId !== actor.id || current.teamSize < 2 || current.status === "completed" || current.status === "cancelled" || current.status === "open") {
      throw new ProjectError("Teammates can be invited after the business accepts the lead.", 409);
    }
    const count = await tx.projectTeamMember.count({ where: { projectId: project.id } });
    if (count >= current.teamSize) throw new ProjectError("This team is already full.", 409);
    const existing = await tx.projectTeamMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId: person.id } },
    });
    if (existing) throw new ProjectError("That person is already on this team.", 409);
    await tx.projectTeamMember.create({
      data: { projectId: project.id, userId: person.id, role: "member", status: "invited" },
    });
  });
  await audit("project.team.invite", "Project", project.id, actor.id, { userId: person.id });
  await notify(person.id, "Team invitation", `${actor.name} invited you to the team for ${project.title}. Open the project to accept.`).catch(() => undefined);
  return { name: person.name };
}

export async function acceptTeamInvite(actor: Actor, slug: string) {
  if (actor.role !== "seeker") throw new ProjectError("Only talent can join a project team.", 403);
  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.status === "completed" || project.status === "cancelled") {
    throw new ProjectError("This project is no longer open for a team.", 409);
  }
  const membership = await prisma.projectTeamMember.findUnique({
    where: { projectId_userId: { projectId: project.id, userId: actor.id } },
  });
  if (!membership || membership.status !== "invited") throw new ProjectError("There is no team invitation for you on this project.", 404);
  await prisma.projectTeamMember.update({ where: { id: membership.id }, data: { status: "active" } });
  await audit("project.team.accept", "Project", project.id, actor.id);
  if (project.acceptedSeekerId) {
    await notify(project.acceptedSeekerId, "Teammate joined", `${actor.name} joined the team for ${project.title}.`).catch(() => undefined);
  }
}

export async function inviteTalentToJob(actor: Actor, slug: string, jobId: unknown) {
  if (actor.role !== "employer") throw new ProjectError("Only the business can send this invitation.", 403);
  if (typeof jobId !== "string" || !jobId.trim()) throw new ProjectError("Choose a role.", 400);
  const project = await prisma.project.findUnique({
    where: { slug },
    include: { teamMembers: { where: { status: "active" }, select: { userId: true } } },
  });
  if (!project || project.employerId !== actor.id) throw new ProjectError("Only the business on this project can send this invitation.", 403);
  if (project.status !== "completed") throw new ProjectError("Invite them after the project is complete.", 409);
  const job = await prisma.job.findFirst({
    where: { id: jobId.trim(), employerId: actor.id, ...openJobWhere },
    select: { id: true, title: true, slug: true },
  });
  if (!job) throw new ProjectError("Choose one of your open roles.", 404);
  const people = new Set<string>();
  if (project.acceptedSeekerId) people.add(project.acceptedSeekerId);
  for (const member of project.teamMembers) people.add(member.userId);
  for (const userId of people) {
    await notify(userId, "Invitation to a role", `${actor.name} invited you to apply for ${job.title}. Open /jobs/${job.slug}.`).catch(() => undefined);
  }
  await audit("project.job.invite", "Project", project.id, actor.id, { jobId: job.id });
}
