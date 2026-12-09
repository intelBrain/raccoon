import { prisma } from "./db";
import { parseJson } from "./json";
import { notify } from "./notify";
import { openJobWhere } from "./listing-visibility";
import {
  MAX_JOB_ALERTS,
  alertSignature,
  jobMatchesAlert,
  parseAlertQuery,
  type AlertJob,
  type JobAlertQuery,
} from "./job-watch";

export async function createJobAlert(userId: string, query: JobAlertQuery) {
  const signature = alertSignature(query);
  const existing = await prisma.jobAlert.findMany({ where: { userId }, select: { id: true, queryJson: true } });
  const duplicate = existing.find((item) => {
    const stored = parseAlertQuery(parseJson(item.queryJson, null));
    return stored ? alertSignature(stored) === signature : false;
  });
  if (duplicate) return { id: duplicate.id, created: false as const };
  if (existing.length >= MAX_JOB_ALERTS) {
    throw new Error("You can keep up to 8 role alerts. Remove one to add another.");
  }
  const alert = await prisma.jobAlert.create({
    data: { userId, queryJson: JSON.stringify(query), channels: JSON.stringify(["email"]) },
  });
  return { id: alert.id, created: true as const };
}

export async function notifyMatchingAlerts(jobIds: string[]) {
  const ids = [...new Set(jobIds.map((id) => id.trim()).filter(Boolean))];
  if (!ids.length) return;
  try {
    const [jobs, alerts] = await Promise.all([
      prisma.job.findMany({
        where: { id: { in: ids }, ...openJobWhere },
        include: { employer: { include: { employer: { select: { companyName: true } } } } },
      }),
      prisma.jobAlert.findMany({
        select: {
          queryJson: true,
          userId: true,
          user: { select: { role: true, status: true, deletedAt: true } },
        },
      }),
    ]);
    for (const job of jobs) {
      const alertJob: AlertJob = {
        title: job.title,
        description: job.descriptionMd,
        location: job.location,
        company: job.employer.employer?.companyName ?? job.employer.name,
        skills: parseJson<string[]>(job.skills, []),
        remote: job.remote,
        experienceLevel: job.experienceLevel,
        openToFirstProject: job.openToFirstProject,
      };
      const seekers = new Set<string>();
      for (const alert of alerts) {
        if (alert.user.role !== "seeker" || alert.user.status !== "active" || alert.user.deletedAt) continue;
        if (alert.userId === job.employerId) continue;
        const query = parseAlertQuery(parseJson(alert.queryJson, null));
        if (query && jobMatchesAlert(alertJob, query)) seekers.add(alert.userId);
      }
      const company = alertJob.company;
      const base = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
      const body = `${company} posted ${job.title} in ${job.location} (${job.remote}). Open the role: ${base}/jobs/${job.slug}`;
      for (const userId of seekers) {
        try {
          await notify(userId, `New role: ${job.title}`, body, "email", true);
        } catch (error) {
          console.error("Role alert failed", error instanceof Error ? error.message : "unknown");
        }
      }
    }
  } catch (error) {
    console.error("Role alert lookup failed", error instanceof Error ? error.message : "unknown");
  }
}
