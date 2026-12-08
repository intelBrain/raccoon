import { revalidateTag, unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { readGuidePairs, type GuidePair } from "@/lib/guide-match";

const KEY = "raccoon_guide";

const loadGuidePayload = unstable_cache(
  async () => {
    const flag = await prisma.featureFlag.findUnique({ where: { key: KEY }, select: { payload: true } });
    return flag?.payload ?? null;
  },
  ["raccoon-guide-payload"],
  { tags: ["raccoon-guide"] },
);

export async function getGuidePairs() {
  return readGuidePairs(await loadGuidePayload());
}

export async function saveGuidePairs(pairs: GuidePair[], actorId: string) {
  const payload = JSON.stringify(pairs);
  const saved = await prisma.$transaction(async (transaction) => {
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
  revalidateTag("raccoon-guide", { expire: 0 });
  return saved;
}
