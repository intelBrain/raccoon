import { prisma } from "@/lib/db";
import { readFeedbackPosts, type FeedbackPost } from "@/lib/homepage-feedback";
import { cachedRead, dropRead } from "@/lib/read-cache";

const KEY = "homepage_feedback";

export async function getHomepageFeedback() {
  return cachedRead("homepage-feedback", 60_000, async () => {
    const flag = await prisma.featureFlag.findUnique({ where: { key: KEY } });
    return readFeedbackPosts(flag?.payload);
  });
}

export async function saveHomepageFeedback(posts: FeedbackPost[], actorId: string) {
  const payload = JSON.stringify(posts);
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key: KEY },
      update: { enabled: true, payload },
      create: { key: KEY, enabled: true, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "site.homepage_feedback.updated",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify({ count: posts.length }),
      },
    });
    dropRead("homepage-feedback");
    return readFeedbackPosts(flag.payload);
  });
}
