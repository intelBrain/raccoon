import { cookies } from "next/headers";
import { cache } from "react";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { assignAccountCode } from "./account-id.ts";
import { hashEquals, hashPassword, otpCode, randomToken, sha256, verifyPassword } from "./crypto";
import { can, type Permission } from "./rbac";
import { parseJson } from "./json";
import { canAccessDepartment, isDepartmentId } from "./department-types";
import { normalizeEmail } from "./email-policy";

const COOKIE = "nexus_session";
const SESSION_MS = 1000 * 60 * 60 * 12;

export async function registerUser(input: {
  email: string;
  password: string;
  name: string;
  role: "seeker" | "employer";
  phone?: string;
  companyName?: string;
}) {
  if (input.password.length < 12) throw new Error("Password must be at least 12 characters.");
  const email = normalizeEmail(input.email);
  if (!email) throw new Error("Enter a valid email address.");
  const user = await prisma.$transaction(async (transaction) => {
    const reservedDepartmentEmail = await transaction.departmentLoginIdentity.findUnique({
      where: { email },
      select: { accountUserId: true },
    });
    if (reservedDepartmentEmail && !reservedDepartmentEmail.accountUserId) {
      throw new Error("This email is reserved for a department login. Contact the platform administrator.");
    }
    const existing = await transaction.user.findUnique({ where: { email } });
    if (existing) throw new Error("An account with this email already exists.");
    return transaction.user.create({
      data: {
        email,
        passwordHash: hashPassword(input.password),
        name: input.name,
        role: input.role,
        phone: input.phone,
        wallet: { create: { balance: 0, currency: "USD" } },
        seeker:
          input.role === "seeker"
            ? { create: { headline: "Open to work", skills: "[]", completeness: 15 } }
            : undefined,
        employer:
          input.role === "employer"
            ? { create: { companyName: input.companyName || `${input.name}'s company` } }
            : undefined,
      },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  await prisma.analyticsEvent.create({
    data: { userId: user.id, name: "signup", properties: JSON.stringify({ role: user.role }) },
  });
  const { notify } = await import("./notify");
  await notify(
    user.id,
    "Welcome to Raccoon",
    user.role === "seeker"
      ? `Hi ${user.name}, your talent account is ready. Choose up to 20 skills to feature in your bio.`
      : `Hi ${user.name}, your business account is ready. Upload a valid company document and the file check verifies the account automatically.`,
    "email",
    true,
  );
  return user;
}

export async function loginUser(email: string, password: string, meta?: { ip?: string; userAgent?: string }) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) throw new Error("Invalid credentials.");
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user || user.deletedAt || user.status !== "active") throw new Error("Invalid credentials.");
  if (!verifyPassword(password, user.passwordHash)) throw new Error("Invalid credentials.");
  if (user.mfaEnabled) {
    const code = otpCode();
    await prisma.otpChallenge.create({
      data: {
        userId: user.id,
        channel: "email",
        codeHash: sha256(code),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    const { sendUserEmail } = await import("./email");
    await sendUserEmail({
      to: user.email,
      subject: "Your Raccoon sign-in code",
      text: `Your one-time sign-in code is ${code}. It expires in 10 minutes.`,
    });
    return { mfaRequired: true as const, userId: user.id, previewOtp: code };
  }
  const session = await createSession(user.id, meta);
  return { mfaRequired: false as const, session, user };
}

export async function verifyOtp(userId: string, code: string, meta?: { ip?: string; userAgent?: string }) {
  return prisma.$transaction(async (transaction) => {
    const challenge = await transaction.otpChallenge.findFirst({
      where: { userId, channel: "email" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if (!challenge || !hashEquals(challenge.codeHash, sha256(code))) throw new Error("Invalid or expired code.");
    const claimed = await transaction.otpChallenge.updateMany({
      where: {
        id: challenge.id, consumed: false, expiresAt: { gt: new Date() },
        user: { status: "active", deletedAt: null, mfaEnabled: true },
      },
      data: { consumed: true },
    });
    if (claimed.count !== 1) throw new Error("Invalid or expired code.");
    const session = await createSession(userId, meta, transaction);
    const user = await transaction.user.findUniqueOrThrow({ where: { id: userId } });
    return { session, user };
  });
}

async function createSession(userId: string, meta?: { ip?: string; userAgent?: string }, client: Prisma.TransactionClient = prisma) {
  const token = randomToken();
  await client.session.create({
    data: {
      userId,
      tokenHash: sha256(token),
      ip: meta?.ip,
      userAgent: meta?.userAgent,
      expiresAt: new Date(Date.now() + SESSION_MS),
    },
  });
  await client.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  await client.auditLog.create({
    data: {
      action: "auth.login",
      entity: "User",
      entityId: userId,
      userId,
      ip: meta?.ip?.split(",")[0]?.trim() || null,
      metadata: "{}",
    },
  });
  return token;
}

export async function setSessionCookie(token: string) {
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MS / 1000,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    const tokenHash = sha256(token);
    const session = await prisma.session.findUnique({ where: { tokenHash }, select: { userId: true } });
    if (session) {
      await prisma.auditLog.create({
        data: {
          action: "auth.logout",
          entity: "User",
          entityId: session.userId,
          userId: session.userId,
          metadata: "{}",
        },
      });
    }
    await prisma.session.deleteMany({ where: { tokenHash } });
  }
  store.delete(COOKIE);
}

export const currentUser = cache(async function currentUser() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      user: {
        include: {
          seeker: {
            select: {
              id: true,
              userId: true,
              headline: true,
              bio: true,
              skills: true,
              experienceJson: true,
              educationJson: true,
              skillFitJson: true,
              projectsJson: true,
              portfolioLinks: true,
              resumeSummary: true,
              resumePath: true,
              resumeFilename: true,
              resumeMimeType: true,
              availability: true,
              salaryMin: true,
              salaryMax: true,
              salaryCurrency: true,
              locations: true,
              remotePreference: true,
              completeness: true,
              verifiedAt: true,
              publicProfile: true,
              anonymizedApply: true,
              careerStage: true,
              photoUrl: true,
              coverUrl: true,
            },
          },
          employer: true,
          wallet: true,
        },
      },
    },
  });
  if (!session || session.expiresAt < new Date() || session.user.deletedAt || session.user.status !== "active") return null;
  if (!session.user.accountCode) session.user.accountCode = await assignAccountCode(prisma, session.user.id);
  return session.user;
});

/** Header-sized account. Skips the resume and wallet rows the menu does not render. */
export const currentAccount = cache(async function currentAccount() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    select: {
      expiresAt: true,
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          department: true,
          status: true,
          deletedAt: true,
          kycStatus: true,
          seeker: { select: { verifiedAt: true } },
        },
      },
    },
  });
  if (!session || session.expiresAt < new Date() || session.user.deletedAt || session.user.status !== "active") return null;
  return session.user;
});

export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export function isPlatformAdmin(user: { role: string; department?: string | null } | null) {
  return user?.role === "admin" && !user.department;
}

export async function requirePlatformAdmin(permission: Permission) {
  const user = await requireUser();
  if (!isPlatformAdmin(user)) throw new Error("Forbidden");
  const attributes = parseJson<Record<string, unknown>>(user.attributes, {});
  attributes.kycStatus = user.kycStatus;
  attributes.suspended = user.status !== "active";
  attributes.department = user.department;
  if (!can(user.role, permission, attributes)) throw new Error("Forbidden");
  return user;
}

export async function requirePermission(permission: Permission) {
  const user = await requireUser();
  const attributes = parseJson<Record<string, unknown>>(user.attributes, {});
  attributes.kycStatus = user.kycStatus;
  attributes.suspended = user.status !== "active";
  attributes.department = user.department;
  if (!can(user.role, permission, attributes)) throw new Error("Forbidden");
  return user;
}

export async function requireDepartmentPermission(permission: Permission, department: string) {
  if (!isDepartmentId(department)) throw new Error("Not found");
  const user = await requirePermission(permission);
  if (!canAccessDepartment(user.department, department)) throw new Error("Forbidden");
  return user;
}

export async function changeCurrentPassword(currentPassword: string, newPassword: string) {
  const user = await requireUser();
  if (newPassword.length < 12 || newPassword.length > 1024) {
    throw new Error("Password must be between 12 and 1024 characters.");
  }
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    throw new Error("Current password is incorrect.");
  }
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) throw new Error("Unauthorized");
  const tokenHash = sha256(token);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    }),
    prisma.session.deleteMany({
      where: { userId: user.id, tokenHash: { not: tokenHash } },
    }),
    prisma.auditLog.create({
      data: {
        action: "account.password.changed",
        entity: "User",
        entityId: user.id,
        userId: user.id,
      },
    }),
  ]);
}

export async function audit(action: string, entity: string, entityId?: string, userId?: string, metadata?: unknown) {
  await prisma.auditLog.create({
    data: {
      action,
      entity,
      entityId,
      userId,
      metadata: JSON.stringify(metadata ?? {}),
    },
  });
}

export async function track(name: string, userId?: string | null, properties?: unknown) {
  await prisma.analyticsEvent.create({
    data: { name, userId: userId ?? undefined, properties: JSON.stringify(properties ?? {}) },
  });
}
