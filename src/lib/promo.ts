import { prisma } from "@/lib/db";
import {
  BLACK_NOVEMBER_KEY,
  defaultBlackNovemberPromo,
  parseBlackNovemberPayload,
  type BlackNovemberPromo,
} from "@/lib/promo-settings";

function promoPayload(promo: BlackNovemberPromo) {
  return JSON.stringify({
    title: promo.title,
    message: promo.message,
    originalPriceMinor: promo.originalPriceMinor,
    discountedPriceMinor: promo.discountedPriceMinor,
    currency: promo.currency,
    expiresAt: promo.expiresAt,
  });
}

export async function getBlackNovemberPromo() {
  const now = new Date();
  const defaultPromo = defaultBlackNovemberPromo(now);
  const flag = await prisma.featureFlag.upsert({
    where: { key: BLACK_NOVEMBER_KEY },
    update: {},
    create: {
      key: BLACK_NOVEMBER_KEY,
      enabled: true,
      payload: promoPayload(defaultPromo),
    },
  });
  return parseBlackNovemberPayload(flag.payload, flag.enabled, now);
}

export async function saveBlackNovemberPromo(promo: BlackNovemberPromo, actorId: string) {
  const payload = promoPayload(promo);
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key: BLACK_NOVEMBER_KEY },
      update: { enabled: promo.enabled, payload },
      create: { key: BLACK_NOVEMBER_KEY, enabled: promo.enabled, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "site.promo.updated",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify({
          enabled: promo.enabled,
          originalPriceMinor: promo.originalPriceMinor,
          discountedPriceMinor: promo.discountedPriceMinor,
          expiresAt: promo.expiresAt,
        }),
      },
    });
    return flag;
  });
}
