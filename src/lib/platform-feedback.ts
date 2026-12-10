import { prisma } from "@/lib/db";
import { audit } from "@/lib/auth";
import type { FeedbackPost } from "@/lib/homepage-feedback";
import { cachedRead, dropRead } from "@/lib/read-cache";

export async function ratingForUser(userId: string) {
  return prisma.platformFeedback.findUnique({
    where: { userId },
    select: { stars: true },
  });
}

export async function saveRating(input: { userId: string; role: "talent" | "business"; stars: number; quote: string }) {
  const existing = await prisma.platformFeedback.findUnique({ where: { userId: input.userId }, select: { stars: true } });
  if (existing) return existing;
  const row = await prisma.platformFeedback.create({
    data: { userId: input.userId, role: input.role, stars: input.stars, quote: input.quote, status: "pending" },
    select: { id: true, stars: true },
  });
  await audit("site.feedback.posted", "PlatformFeedback", row.id, input.userId, { stars: input.stars });
  return { stars: row.stars };
}

export async function pendingFeedback() {
  return prisma.platformFeedback.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "asc" },
    select: { id: true, role: true, stars: true, quote: true, createdAt: true, user: { select: { name: true } } },
  });
}

export async function reviewFeedback(id: string, decision: "approved" | "declined", actorId: string) {
  const row = await prisma.platformFeedback.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!row || row.status !== "pending") return null;
  const updated = await prisma.platformFeedback.update({
    where: { id },
    data: { status: decision, reviewedBy: actorId, reviewedAt: new Date() },
    select: { id: true, status: true },
  });
  await audit("site.feedback.reviewed", "PlatformFeedback", id, actorId, { status: decision });
  dropRead("approved-feedback");
  return updated;
}

export async function approvedFeedbackPosts(): Promise<FeedbackPost[]> {
  return cachedRead("approved-feedback", 60_000, async () => {
    const rows = await prisma.platformFeedback.findMany({
      where: { status: "approved" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { role: true, stars: true, quote: true, user: { select: { name: true } } },
    });
    return rows.map((row) => ({
      name: row.user.name,
      role: row.role === "business" ? "business" : "talent",
      stars: row.stars,
      quote: row.quote,
    }));
  });
}
