import { prisma } from "@/lib/db";
import { readGuidePairs, type GuidePair } from "@/lib/guide-match";

const KEY = "raccoon_guide";

export async function getGuidePairs() {
  const flag = await prisma.featureFlag.findUnique({ where: { key: KEY } });
  return readGuidePairs(flag?.payload);
}

export async function saveGuidePairs(pairs: GuidePair[], actorId: string) {
  const payload = JSON.stringify(pairs);
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key: KEY },
      update: { enabled: true, payload },
      create: { key: KEY, enabled: true, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "site.raccoon_guide.updated",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: payload,
      },
    });
    return readGuidePairs(flag.payload);
  });
}
