import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/crypto.ts";

const datasourceUrl =
  process.env.DATABASE_POSTGRES_URL_NON_POOLING ||
  process.env.DIRECT_URL ||
  process.env.DATABASE_URL;
if (!datasourceUrl) throw new Error("Set DIRECT_URL or DATABASE_URL before creating the platform administrator.");
if (process.env.PLATFORM_ADMIN_CONFIRM_CREATE !== "yes") {
  throw new Error("Set PLATFORM_ADMIN_CONFIRM_CREATE=yes to confirm this one-time administrator bootstrap.");
}

const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase() ?? "";
const name = process.env.PLATFORM_ADMIN_NAME?.trim() ?? "";
const password = process.env.PLATFORM_ADMIN_PASSWORD ?? "";
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
  throw new Error("Set a valid PLATFORM_ADMIN_EMAIL.");
}
if (name.length < 2 || name.length > 160) {
  throw new Error("Set PLATFORM_ADMIN_NAME to a name between 2 and 160 characters.");
}
if (password.length < 16 || password.length > 1024) {
  throw new Error("Set PLATFORM_ADMIN_PASSWORD to a password between 16 and 1024 characters.");
}

async function main() {
  const prisma = new PrismaClient({ datasourceUrl });
  try {
    const [existingAccount, existingPlatformAdmin] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
    prisma.user.findFirst({
      where: { role: "admin", department: null, deletedAt: null },
      select: { id: true },
    }),
    ]);
    if (existingAccount) throw new Error("An account already uses PLATFORM_ADMIN_EMAIL.");
    if (existingPlatformAdmin) throw new Error("A platform administrator already exists; use that account to manage administrator access.");

    const account = await prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          email,
          name,
          passwordHash: hashPassword(password),
          role: "admin",
          emailVerified: true,
          wallet: { create: { balance: 0, currency: "USD" } },
        },
        select: { id: true, email: true },
      });
      await transaction.auditLog.create({
        data: {
          action: "platform.admin.bootstrapped",
          entity: "User",
          entityId: user.id,
          userId: user.id,
        },
      });
      return user;
    });
    console.log(`Created the platform administrator ${account.email}. The password is not logged.`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
