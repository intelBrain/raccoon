import { audit } from "./auth";
import { prisma } from "./db";
import { nextFeeStatus } from "./direct-connect-escrow-policy";
import { notify } from "./notify";
import { refreshSeekerVerification } from "./verification";
import { FUNDS_FROZEN_MESSAGE, fundsAreFrozen } from "./funds-freeze";

export { FEE_WITH_PLATFORM, feeIsWithPlatform, nextFeeStatus } from "./direct-connect-escrow-policy";

export async function confirmDirectConnectFee(actorId: string, connectionId: string) {
  const existing = await prisma.connection.findUnique({
    where: { id: connectionId },
    include: { job: { select: { title: true } }, project: { select: { title: true } } },
  });
  if (!existing || nextFeeStatus(existing.status, "confirm") !== "awaiting_release") {
    throw new Error("This fee is not waiting for confirmation.");
  }
  const updated = await prisma.connection.updateMany({
    where: { id: connectionId, status: "awaiting_confirmation", paidAt: { not: null } },
    data: { status: "awaiting_release" },
  });
  if (updated.count !== 1) throw new Error("This fee is not waiting for confirmation.");
  const title = existing.job?.title ?? existing.project?.title ?? "your listing";
  await notify(
    existing.seekerId,
    "Your application is ready",
    `The platform confirmed your Direct Connect fee for ${title}. Release it to the platform account to finish the application.`,
    "email",
    true,
  );
  await audit("connection.fee.confirmed", "Connection", connectionId, actorId, { status: "awaiting_release" });
  return "Fee confirmed. The talent can release it into the platform account.";
}

export async function releaseDirectConnectFee(seekerId: string, connectionId: string) {
  const existing = await prisma.connection.findUnique({
    where: { id: connectionId },
    select: { id: true, seekerId: true, status: true, feeMinor: true, currency: true },
  });
  if (!existing || existing.seekerId !== seekerId || nextFeeStatus(existing.status, "release") !== "held") {
    throw new Error("This fee is not ready to release.");
  }
  const talent = await prisma.user.findUnique({ where: { id: seekerId }, select: { attributes: true } });
  if (fundsAreFrozen(talent?.attributes)) throw new Error(FUNDS_FROZEN_MESSAGE);
  const updated = await prisma.connection.updateMany({
    where: { id: connectionId, seekerId, status: "awaiting_release" },
    data: { status: "held" },
  });
  if (updated.count !== 1) throw new Error("This fee is not ready to release.");
  await notify(
    seekerId,
    "Fee held by the platform",
    `Your Direct Connect fee of ${(existing.feeMinor / 100).toFixed(2)} ${existing.currency} is now in the platform account.`,
    "email",
    true,
  );
  await audit("connection.fee.released", "Connection", connectionId, seekerId, {
    amountMinor: existing.feeMinor,
    currency: existing.currency,
    holder: "platform",
  });
  await refreshSeekerVerification(seekerId);
}
