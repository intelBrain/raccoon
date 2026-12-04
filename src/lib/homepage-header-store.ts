import { prisma } from "@/lib/db";
import { readHomepageHeader, type HomepageHeaderOverride } from "@/lib/homepage-header";

const KEY = "homepage_header";

export async function getHomepageHeaderOverride() {
  const flag = await prisma.featureFlag.findUnique({ where: { key: KEY } });
  return readHomepageHeader(flag?.payload);
}

export async function saveHomepageHeader(header: HomepageHeaderOverride, actorId: string) {
  const payload = JSON.stringify(header);
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key: KEY },
      update: { enabled: true, payload },
      create: { key: KEY, enabled: true, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "site.homepage_header.updated",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify(header),
      },
    });
    return readHomepageHeader(flag.payload);
  });
}
