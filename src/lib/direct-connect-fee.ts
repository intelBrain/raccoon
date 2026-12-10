import "server-only";
import { prisma } from "@/lib/db";
import { cachedRead, dropRead } from "@/lib/read-cache";
import {
  DEFAULT_DIRECT_CONNECT_FEE_MINOR,
  MAX_DIRECT_CONNECT_FEE_MINOR,
  MIN_DIRECT_CONNECT_FEE_MINOR,
} from "@/lib/direct-connect-fee-policy";

export { DEFAULT_DIRECT_CONNECT_FEE_MINOR, parseDirectConnectFee } from "@/lib/direct-connect-fee-policy";
export const DIRECT_CONNECT_FEE_KEY = "direct_connect_base_fee";

export type DirectConnectOffer = { enabled: boolean; baseFeeMinor: number };

export async function getDirectConnectOffer(): Promise<DirectConnectOffer> {
  return cachedRead("direct-connect-offer", 60_000, readDirectConnectOffer);
}

async function readDirectConnectOffer(): Promise<DirectConnectOffer> {
  const flag = await prisma.featureFlag.findUnique({ where: { key: DIRECT_CONNECT_FEE_KEY } });
  if (!flag) return { enabled: true, baseFeeMinor: DEFAULT_DIRECT_CONNECT_FEE_MINOR };
  try {
    const payload: unknown = JSON.parse(flag.payload);
    if (
      payload &&
      typeof payload === "object" &&
      "baseFeeMinor" in payload &&
      typeof payload.baseFeeMinor === "number" &&
      Number.isSafeInteger(payload.baseFeeMinor) &&
      payload.baseFeeMinor >= MIN_DIRECT_CONNECT_FEE_MINOR &&
      payload.baseFeeMinor <= MAX_DIRECT_CONNECT_FEE_MINOR
    ) return { enabled: flag.enabled, baseFeeMinor: payload.baseFeeMinor };
  } catch (error) {
    console.error("Could not parse the Direct Connect fee setting:", error);
  }
  throw new Error("The Direct Connect fee setting is invalid. Ask a platform administrator to reset it.");
}

export async function getDirectConnectBaseFee() {
  return (await getDirectConnectOffer()).baseFeeMinor;
}

export async function saveDirectConnectBaseFee(baseFeeMinor: number, enabled: boolean, actorId: string) {
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key: DIRECT_CONNECT_FEE_KEY },
      update: { enabled, payload: JSON.stringify({ baseFeeMinor }) },
      create: {
        key: DIRECT_CONNECT_FEE_KEY,
        enabled,
        payload: JSON.stringify({ baseFeeMinor }),
      },
    });
    await transaction.auditLog.create({
      data: {
        action: "direct_connect.fee.updated",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify({ baseFeeMinor, enabled }),
      },
    });
    return { enabled, baseFeeMinor };
  }).finally(() => {
    dropRead("direct-connect-offer");
  });
}
