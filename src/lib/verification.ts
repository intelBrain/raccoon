import { prisma } from "./db";
import { notify } from "./notify";
import { isEligibleForSeekerVerification } from "./verification-policy";

export { isAccountVerified, isSeekerVerified } from "./verification-policy";
export { isEmployerVerified } from "./verification-policy";
export { hasCompletedBio } from "./profile-policy";

export async function hasPaidApplication(userId: string) {
  const paid = await prisma.connection.findFirst({
    where: {
      seekerId: userId,
      paidAt: { not: null },
      status: { in: ["active", "hired"] },
    },
    select: { id: true },
  });
  return Boolean(paid);
}

/** Green badge when a seeker has HR-verified identity and a paid connection. */
export async function refreshSeekerVerification(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { seeker: true },
  });
  if (!user?.seeker || user.role !== "seeker") {
    return { verified: false as const, newlyVerified: false as const };
  }

  const paid = await hasPaidApplication(userId);
  const shouldVerify = isEligibleForSeekerVerification(user.kycStatus, paid);
  const wasVerified = Boolean(user.seeker.verifiedAt);

  if (shouldVerify && !wasVerified) {
    await prisma.seekerProfile.update({
      where: { userId },
      data: { verifiedAt: new Date() },
    });
    await notify(
      userId,
      "You’re Raccoon Verified",
      "Congratulations — your profile now shows a green verification checkmark. Human Resources reviewed your identity and you’ve paid to connect with an employer.",
      "email",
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
