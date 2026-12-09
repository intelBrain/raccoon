import { getDirectConnectOffer } from "./direct-connect-fee";
import { prisma } from "./db";
import { parseJson } from "./json";
import { hasSampleProject } from "./profile-policy";
import { canAward, type AwardInput } from "./project-loop";

export function awardFromProfile(
  profile: { resumePath?: string | null; skillFitJson?: string | null; projectsJson?: string | null } | null | undefined,
  paidDirectConnect: boolean,
  kycStatus?: string,
  options?: { requireCv?: boolean },
) {
  const projects = parseJson<{ title?: string; summary?: string }[]>(profile?.projectsJson ?? "[]", []);
  const sample = projects.find((item) => hasSampleProject(item.title, item.summary));
  const input: AwardInput = {
    sampleTitle: sample?.title ?? "",
    sampleSummary: sample?.summary ?? "",
    hasCv: Boolean(profile?.resumePath),
    skillFit: parseJson<string[]>(profile?.skillFitJson ?? "[]", []),
    paidDirectConnect,
    kycStatus,
    requireCv: options?.requireCv,
  };
  return canAward(input);
}

export async function paidConnectFor(seekerId: string, target: { jobId?: string; projectId?: string }) {
  const row = await prisma.connection.findFirst({
    where: {
      seekerId,
      paidAt: { not: null },
      status: { in: ["held", "active", "hired"] },
      ...(target.jobId ? { jobId: target.jobId } : {}),
      ...(target.projectId ? { projectId: target.projectId } : {}),
    },
    select: { id: true },
  });
  return Boolean(row);
}

export async function awardDecision(seekerId: string, target: { jobId?: string; projectId?: string }) {
  const [user, paidDirectConnect, offer] = await Promise.all([
    prisma.user.findUnique({
      where: { id: seekerId },
      select: {
        kycStatus: true,
        seeker: { select: { resumePath: true, skillFitJson: true, projectsJson: true } },
      },
    }),
    paidConnectFor(seekerId, target),
    getDirectConnectOffer(),
  ]);
  return awardFromProfile(user?.seeker, paidDirectConnect || !offer.enabled, user?.kycStatus);
}
