import { prisma } from "@/lib/db";
import { emptySocialLinks, parseSocialLinksPayload, type SocialLinks } from "@/lib/social-settings";

const SOCIAL_LINKS_KEY = "social_media_links";

export async function getSocialLinks() {
  const flag = await prisma.featureFlag.findUnique({ where: { key: SOCIAL_LINKS_KEY } });
  return flag ? parseSocialLinksPayload(flag.payload) : emptySocialLinks();
}

export async function saveSocialLinks(links: SocialLinks, actorId: string) {
  const payload = JSON.stringify(links);
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key: SOCIAL_LINKS_KEY },
      update: { enabled: true, payload },
      create: { key: SOCIAL_LINKS_KEY, enabled: true, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "site.social_links.updated",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify({ configuredPlatforms: Object.values(links).filter(Boolean).length }),
      },
    });
    return flag;
  });
}
