import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { sendUserEmail } from "@/lib/email";
import { normalizeEmail } from "@/lib/email-policy";
import { otpCode, sha256 } from "@/lib/crypto";

const DOMAIN = () => (process.env.RACCOON_EMAIL_DOMAIN || "raccoon.com").toLowerCase();

export function raccoonMailboxAddress(label: string) {
  const domain = DOMAIN();
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "").slice(0, 24) || "business";
  const suffix = randomBytes(3).toString("hex");
  return `${slug}.${suffix}@${domain}`;
}

export async function issueRaccoonMailbox(userId: string, label: string) {
  const existing = await prisma.raccoonMailbox.findFirst({
    where: { userId, kind: "raccoon", purpose: "business_identity" },
  });
  if (existing) return existing;
  return prisma.raccoonMailbox.create({
    data: {
      userId,
      address: raccoonMailboxAddress(label),
      kind: "raccoon",
      purpose: "business_identity",
      verifiedAt: new Date(),
    },
  });
}

export async function sendEmailVerificationCode(userId: string, email: string) {
  const address = normalizeEmail(email);
  if (!address) throw new Error("Enter a valid email address.");
  const code = otpCode();
  await prisma.otpChallenge.create({
    data: {
      userId,
      channel: `email-verify:${address}`,
      codeHash: sha256(code),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });
  const result = await sendUserEmail({
    to: address,
    subject: "Your Raccoon verification code",
    text: `Your Raccoon verification code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
  });
  return { address, delivered: result.delivered };
}

export async function confirmEmailVerificationCode(userId: string, email: string, code: string) {
  const address = normalizeEmail(email);
  if (!address || !/^\d{6}$/.test(code)) throw new Error("Enter the email address and the 6-digit code.");
  const challenge = await prisma.otpChallenge.findFirst({
    where: { userId, channel: `email-verify:${address}`, consumed: false, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!challenge || challenge.codeHash !== sha256(code)) throw new Error("That code is not valid.");
  await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.otpChallenge.updateMany({
      where: { id: challenge.id, consumed: false, expiresAt: { gt: new Date() } },
      data: { consumed: true },
    });
    if (claimed.count !== 1) throw new Error("That code is not valid.");
    await transaction.raccoonMailbox.upsert({
      where: { address },
      update: { verifiedAt: new Date(), userId },
      create: { userId, address, kind: "external", purpose: "business_identity", verifiedAt: new Date() },
    });
  });
  return address;
}
