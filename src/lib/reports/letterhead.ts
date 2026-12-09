import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEPARTMENTS } from "../department-types.ts";

const LOGO_FILES = ["raccoon-logo-on-dark.png", "raccoon-logo.png", "raccoon-icon-on-dark.png", "raccoon-icon.png"];

let logoCache: { path: string; bytes: Buffer } | null | undefined;

export function letterheadLogo() {
  if (logoCache !== undefined) return logoCache;
  const path = LOGO_FILES.map((file) => join(process.cwd(), "public", file)).find((file) => existsSync(file));
  logoCache = path ? { path, bytes: readFileSync(path) } : null;
  return logoCache;
}

export type ReportLetterhead = {
  name: string;
  kind: "company" | "party";
  detail: string;
};

export const COMPANY_LETTERHEAD: ReportLetterhead = {
  name: "Raccoon Technology Limited",
  kind: "company",
  detail: "International House, 50 Essex Street, London, UK",
};

export function partyLetterhead(name: string): ReportLetterhead {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 120);
  return {
    name: clean || "Account",
    kind: "party",
    detail: "Raccoon Technology Limited",
  };
}

export function reportTitle(scope: string) {
  if (scope === "payments") return "Full payment ledger";
  if (scope === "operations") return "Platform operations";
  if (scope === "employer") return "Employer hiring report";
  if (scope === "seeker") return "Seeker job search report";
  const department = DEPARTMENTS.find((item) => item.id === scope);
  if (!department) throw new Error("Forbidden");
  return `${department.name} department report`;
}

export function appOrigin() {
  const explicit = process.env.APP_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (production) return `https://${production}`;
  const preview = process.env.VERCEL_URL?.trim();
  if (preview) return `https://${preview}`;
  return "http://127.0.0.1:3000";
}
