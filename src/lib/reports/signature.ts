import { createHmac } from "node:crypto";
import type { Report } from "./render.ts";

export function reportSigningSecret(secret = process.env.REPORT_SIGNING_SECRET || process.env.AUTH_SECRET || "") {
  return secret.length >= 32 ? secret : null;
}

export function signReport(report: Report, secret: string) {
  const canonical = JSON.stringify({
    title: report.title,
    generatedAt: report.generatedAt.toISOString(),
    letterhead: report.letterhead ?? null,
    verifyUrl: report.verifyUrl ?? null,
    sheets: report.sheets.map((sheet) => ({
      name: sheet.name,
      columns: sheet.columns,
      rows: sheet.rows.map((row) => row.map((cell) => (cell instanceof Date ? cell.toISOString() : cell))),
    })),
  });
  return createHmac("sha256", secret).update(canonical).digest("hex");
}
