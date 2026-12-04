import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const datasourceUrl = process.env.DATABASE_URL;

if (!datasourceUrl) {
  throw new Error("DATABASE_URL must be configured before using the database.");
}

// A `next dev` process can keep a Prisma client from before `prisma generate`.
const cached = globalForPrisma.prisma as (PrismaClient & { project?: { findMany?: unknown } }) | undefined;
if (cached && typeof cached.project?.findMany !== "function") {
  void cached.$disconnect();
  globalForPrisma.prisma = undefined;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
