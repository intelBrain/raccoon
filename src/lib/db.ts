import { PrismaClient } from "@prisma/client";
import { createAccountCode, isAccountCodeConflict } from "./account-id.ts";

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

function createClient() {
  const base = new PrismaClient({
    datasourceUrl,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
  return base.$extends({
    query: {
      user: {
        async create({ args, query }) {
          for (let attempt = 0; attempt < 5; attempt += 1) {
            if (!args.data.accountCode) args.data.accountCode = createAccountCode();
            try {
              return await query(args);
            } catch (error) {
              if (!isAccountCodeConflict(error) || attempt === 4) throw error;
              args.data.accountCode = undefined;
            }
          }
          throw new Error("Could not allocate an account ID.");
        },
        async createMany({ args, query }) {
          const rows = Array.isArray(args.data) ? args.data : [args.data];
          for (const row of rows) {
            if (!row.accountCode) row.accountCode = createAccountCode();
          }
          return query(args);
        },
      },
    },
  });
}

export const prisma = (globalForPrisma.prisma ?? createClient()) as unknown as PrismaClient;

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
