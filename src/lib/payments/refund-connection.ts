import type { Prisma } from "@prisma/client";

/** Revoke the introduction and its verification benefit in the same refund transaction. */
export async function refundConnection(
  transaction: Prisma.TransactionClient,
  payment: { connectionId: string | null; userId: string },
) {
  if (!payment.connectionId) return;
  await transaction.connection.updateMany({
    where: { id: payment.connectionId, seekerId: payment.userId, status: { in: ["awaiting_confirmation", "awaiting_release", "held", "active", "hired"] } },
    data: { status: "refunded" },
  });
  await transaction.seekerProfile.updateMany({
    where: {
      userId: payment.userId,
      verifiedAt: { not: null },
      user: { connectionsFrom: { none: { paidAt: { not: null }, status: { in: ["held", "active", "hired"] } } } },
    },
    data: { verifiedAt: null },
  });
}
