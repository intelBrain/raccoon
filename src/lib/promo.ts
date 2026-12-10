import { prisma } from "@/lib/db";
import { cachedRead, dropRead } from "@/lib/read-cache";
import {
  BLACK_NOVEMBER_KEY,
  defaultBlackNovemberPromo,
  defaultSeasonalOffer,
  offerKey,
  parseBlackNovemberPayload,
  readPromoRecord,
  type BlackNovemberPromo,
  type OfferId,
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
  return cachedRead("promo:black-november", 60_000, async () => {
    const now = new Date();
    const defaultPromo = defaultBlackNovemberPromo(now);
    const existing = await prisma.featureFlag.findUnique({ where: { key: BLACK_NOVEMBER_KEY } });
    const flag = existing ?? await prisma.featureFlag.create({
      data: {
        key: BLACK_NOVEMBER_KEY,
        enabled: true,
        payload: promoPayload(defaultPromo),
      },
    }).catch(() => prisma.featureFlag.findUniqueOrThrow({ where: { key: BLACK_NOVEMBER_KEY } }));
    return parseBlackNovemberPayload(flag.payload, flag.enabled, now);
  });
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
    dropRead("promo:black-november");
    dropRead("offer:black-november");
    return flag;
  });
}

export async function readOffer(id: OfferId) {
  return cachedRead(`offer:${id}`, 60_000, async () => {
    const defaults = defaultSeasonalOffer(id);
    const flag = await prisma.featureFlag.findUnique({ where: { key: offerKey(id) } });
    if (!flag) return { ...defaults, enabled: id === "black-november" ? defaults.enabled : false };
    return readPromoRecord(flag.payload, flag.enabled) ?? { ...defaults, enabled: flag.enabled };
  });
}

export async function saveSeasonalOffer(id: Exclude<OfferId, "black-november">, promo: BlackNovemberPromo, actorId: string) {
  const payload = promoPayload(promo);
  const key = offerKey(id);
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key },
      update: { enabled: promo.enabled, payload },
      create: { key, enabled: promo.enabled, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "site.promo.updated",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify({ offer: id, enabled: promo.enabled, expiresAt: promo.expiresAt }),
      },
    });
    dropRead(`offer:${id}`);
    return promo;
  });
}

export async function setOfferEnabled(id: OfferId, enabled: boolean, actorId: string) {
  const key = offerKey(id);
  const defaults = defaultSeasonalOffer(id);
  return prisma.$transaction(async (transaction) => {
    const existing = await transaction.featureFlag.findUnique({ where: { key } });
    const flag = await transaction.featureFlag.upsert({
      where: { key },
      update: { enabled },
      create: { key, enabled, payload: promoPayload({ ...defaults, enabled }) },
    });
    if (!existing) {
      await transaction.featureFlag.update({ where: { id: flag.id }, data: { payload: promoPayload({ ...defaults, enabled }) } });
    }
    await transaction.auditLog.create({
      data: {
        action: "site.promo.toggled",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify({ offer: id, enabled }),
      },
    });
    dropRead(`offer:${id}`);
    if (id === "black-november") dropRead("promo:black-november");
    return { ...((existing ? readPromoRecord(existing.payload, enabled) : null) ?? { ...defaults, enabled }) };
  });
}
