import { prisma } from "@/lib/db";
import { readHomepageStats, type HomepageStatOverrides } from "@/lib/homepage-stats";

const KEY = "homepage_stats";

export async function getHomepageStatOverrides() {
  const flag = await prisma.featureFlag.findUnique({ where: { key: KEY } });
  return readHomepageStats(flag?.payload);
}

export async function saveHomepageStats(stats: HomepageStatOverrides, actorId: string) {
  const payload = JSON.stringify(stats);
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key: KEY },
      update: { enabled: true, payload },
      create: { key: KEY, enabled: true, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "site.homepage_stats.updated",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify(stats),
      },
    });
    return readHomepageStats(flag.payload);
  });
}
