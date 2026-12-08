import { prisma } from "./db";
import { parseJson } from "./json";
import { notifyPaymentEvent } from "./notify";
import { hasSampleProject, hasSkillFit } from "./profile-policy";
import { isEligibleForSeekerVerification } from "./verification-policy";

export { isAccountVerified, isSeekerVerified } from "./verification-policy";
export { isEmployerVerified } from "./verification-policy";
export { hasCompletedBio } from "./profile-policy";

export async function hasPaidApplication(userId: string) {
  const paid = await prisma.connection.findFirst({
    where: {
      seekerId: userId,
      paidAt: { not: null },
      status: { in: ["held", "active", "hired"] },
    },
    select: { id: true },
  });
  return Boolean(paid);
}

/** Green badge when a seeker has a sample project, a CV, three skill points, and a paid Direct Connect. */
export async function refreshSeekerVerification(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { seeker: true },
  });
  if (!user?.seeker || user.role !== "seeker") {
    return { verified: false as const, newlyVerified: false as const };
  }

  const projects = parseJson<{ title?: string; summary?: string }[]>(user.seeker.projectsJson, []);
  const sample = projects.find((item) => hasSampleProject(item.title, item.summary));
  const paid = await hasPaidApplication(userId);
  const shouldVerify = isEligibleForSeekerVerification({
    hasSampleProject: Boolean(sample),
    hasCv: Boolean(user.seeker.resumePath),
    hasSkillFit: hasSkillFit(parseJson<string[]>(user.seeker.skillFitJson, [])),
    hasPaidConnection: paid,
  });
  const wasVerified = Boolean(user.seeker.verifiedAt);

  if (shouldVerify && !wasVerified) {
    await prisma.seekerProfile.update({
      where: { userId },
      data: { verifiedAt: new Date() },
    });
    await notifyPaymentEvent(
      userId,
      "You’re Raccoon Verified",
      "Your profile now shows a green checkmark. You have a sample project, a CV, three skill points, and a paid Direct Connect.",
    );
    return { verified: true as const, newlyVerified: true as const };
  }

  if (!shouldVerify && wasVerified) {
    await prisma.seekerProfile.update({
      where: { userId },
      data: { verifiedAt: null },
    });
    return { verified: false as const, newlyVerified: false as const };
  }

  return { verified: shouldVerify, newlyVerified: false as const };
}
