import { randomBytes } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";

/** Unambiguous alphabet. 32 symbols, so each character is exactly 5 unbiased bits. */
export const ACCOUNT_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

const ACCOUNT_CODE = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/;

/**
 * 12-character public account ID.
 * Draws 12 cryptographic bytes and maps each with modulo 32.
 * 256 is divisible by 32, so the mapping has no modulo bias.
 * 32^12 possibilities, with no look-alike characters.
 */
export function createAccountCode() {
  const bytes = randomBytes(12);
  let code = "";
  for (const byte of bytes) code += ACCOUNT_ALPHABET[byte % 32];
  return code;
}

export function isAccountCode(value: string) {
  return ACCOUNT_CODE.test(value);
}

export function isAccountCodeConflict(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return false;
  const target = error.meta?.target;
  const text = Array.isArray(target) ? target.join(",") : String(target ?? "");
  return text.includes("accountCode");
}

type AccountWriter = Pick<PrismaClient, "user"> | Prisma.TransactionClient;

export async function assignAccountCode(db: AccountWriter, userId: string) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const accountCode = createAccountCode();
      await db.user.update({ where: { id: userId }, data: { accountCode } });
      return accountCode;
    } catch (error) {
      if (!isAccountCodeConflict(error) || attempt === 4) throw error;
    }
  }
  throw new Error("Could not allocate an account ID.");
}

export async function ensureAccountCodes(db: AccountWriter) {
  for (let batch = 0; batch < 40; batch += 1) {
    const missing = await db.user.findMany({ where: { accountCode: null }, select: { id: true }, take: 200 });
    if (missing.length === 0) return;
    for (const user of missing) await assignAccountCode(db, user.id);
  }
}
