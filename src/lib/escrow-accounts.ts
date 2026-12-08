import { prisma } from "./db";
import { type EscrowDestination, withEscrowMoney } from "./escrow-rails";

export async function saveEscrowDestination(userId: string, side: "send" | "receive", destination: EscrowDestination) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { attributes: true, role: true } });
  if (!user || (user.role !== "seeker" && user.role !== "employer")) {
    throw new Error("Only talent and businesses can choose an escrow account.");
  }
  await prisma.user.update({
    where: { id: userId },
    data: { attributes: withEscrowMoney(user.attributes, side === "send" ? { send: destination } : { receive: destination }) },
  });
}
