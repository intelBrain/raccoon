import { prisma } from "@/lib/db";
import { cachedRead, dropRead } from "@/lib/read-cache";
import { readHomepageCopy, readHomepageHeader, type HomepageCopy, type HomepageHeaderOverride } from "@/lib/homepage-header";

const KEY = "homepage_header";

export async function getHomepagePresentation() {
  return cachedRead("homepage", 60_000, async () => {
    const flag = await prisma.featureFlag.findUnique({ where: { key: KEY } });
    return {
      header: readHomepageHeader(flag?.payload),
      copy: readHomepageCopy(flag?.payload),
    };
  });
}

export async function getHomepageHeaderOverride() {
  const presentation = await getHomepagePresentation();
  return presentation.header;
}

export async function saveHomepageHeader(header: HomepageHeaderOverride, copy: HomepageCopy, actorId: string) {
  const saved = { ...header, copy };
  const payload = JSON.stringify(saved);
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
        metadata: payload,
      },
    });
    dropRead("homepage");
    return {
      header: readHomepageHeader(flag.payload),
      copy: readHomepageCopy(flag.payload),
    };
  });
}
