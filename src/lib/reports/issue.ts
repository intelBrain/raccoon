import { createHmac, randomBytes } from "node:crypto";
import { createAccountCode, isAccountCodeConflict } from "../account-id.ts";
import { prisma } from "../db.ts";
import { appOrigin, COMPANY_LETTERHEAD, partyLetterhead, reportTitle } from "./letterhead.ts";
import { platformReport } from "./platform.ts";
import type { Report } from "./render.ts";
import { reportSigningSecret, signReport } from "./signature.ts";
import { workspaceReport } from "./workspaces.ts";

export async function scopedReport(scope: string, user: { id: string; role: string; department: string | null }, generatedAt = new Date()) {
  if (scope === "operations" || scope === "payments") return platformReport(scope, generatedAt);
  return workspaceReport(scope, user, generatedAt);
}

function isIdConflict(error: unknown) {
  return isAccountCodeConflict(error) || (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002");
}

export async function issueCertificate(input: {
  scope: string;
  title: string;
  letterhead?: string;
  ownerUserId?: string | null;
  generatedAt?: Date;
  payload: Record<string, string | number | null>;
}) {
  const secret = reportSigningSecret();
  if (!secret) throw new Error("Set AUTH_SECRET or REPORT_SIGNING_SECRET before signing a document.");
  const letterhead = input.letterhead ?? COMPANY_LETTERHEAD.name;
  const generatedAt = input.generatedAt ?? new Date();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = createAccountCode();
    const verifyUrl = `${appOrigin()}/verify/${id}`;
    const signature = createHmac("sha256", secret).update(JSON.stringify({
      ...input.payload,
      title: input.title,
      letterhead,
      verifyUrl,
      generatedAt: generatedAt.toISOString(),
    })).digest("hex");
    try {
      await prisma.reportSignature.create({
        data: {
          id,
          signature,
          title: input.title,
          letterhead,
          scope: input.scope,
          generatedAt,
          ownerUserId: input.ownerUserId ?? null,
        },
      });
      return { id, verifyUrl, signature };
    } catch (error) {
      if (!isIdConflict(error) || attempt === 4) throw error;
    }
  }
  throw new Error("Could not sign the document.");
}

export async function issueSnapshot(report: Report, meta: { scope: string; ownerUserId: string }) {
  const secret = reportSigningSecret();
  if (!secret) throw new Error("Set AUTH_SECRET or REPORT_SIGNING_SECRET before downloading a signed report.");
  const letterhead = report.letterhead ?? COMPANY_LETTERHEAD;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = createAccountCode();
    const verifyUrl = `${appOrigin()}/verify/${id}`;
    const stamped = { ...report, letterhead, verifyUrl };
    const signature = signReport(stamped, secret);
    try {
      await prisma.reportSignature.create({
        data: {
          id,
          signature,
          title: report.title,
          letterhead: letterhead.name,
          scope: meta.scope,
          generatedAt: report.generatedAt,
          ownerUserId: meta.ownerUserId,
        },
      });
      return { ...stamped, signature };
    } catch (error) {
      if (!isIdConflict(error) || attempt === 4) throw error;
    }
  }
  throw new Error("Could not sign the report.");
}

export async function openLiveWorkbook(scope: string, ownerUserId: string) {
  const existing = await prisma.liveWorkbook.findFirst({
    where: { ownerUserId, scope, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: { token: true },
  });
  if (existing) return existing.token;

  const secret = reportSigningSecret();
  if (!secret) throw new Error("Set AUTH_SECRET or REPORT_SIGNING_SECRET before opening a live workbook.");
  const profile = await prisma.user.findUnique({
    where: { id: ownerUserId },
    select: { name: true, role: true, employer: { select: { companyName: true } } },
  });
  const letterhead = scope === "employer" || scope === "seeker"
    ? partyLetterhead(scope === "employer" ? profile?.employer?.companyName || profile?.name || "Business" : profile?.name || "Talent")
    : COMPANY_LETTERHEAD;
  const title = reportTitle(scope);
  const createdAt = new Date();
  const signature = createHmac("sha256", secret).update(JSON.stringify({
    kind: "live-workbook",
    scope,
    title,
    letterhead: letterhead.name,
    ownerUserId,
    createdAt: createdAt.toISOString(),
  })).digest("hex");

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = randomBytes(32).toString("hex");
    const signatureId = createAccountCode();
    try {
      await prisma.reportSignature.create({
        data: {
          id: signatureId,
          signature,
          title,
          letterhead: letterhead.name,
          scope,
          generatedAt: createdAt,
          ownerUserId,
          livePath: `/live/${token}`,
        },
      });
      await prisma.liveWorkbook.create({
        data: { id: createAccountCode(), token, scope, ownerUserId, signatureId },
      });
      return token;
    } catch (error) {
      if (!isIdConflict(error) || attempt === 4) throw error;
    }
  }
  throw new Error("Could not open the live workbook.");
}

export async function liveWorkbook(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const workbook = await prisma.liveWorkbook.findUnique({
    where: { token },
    include: {
      signature: true,
      owner: { select: { id: true, role: true, department: true, status: true, deletedAt: true } },
    },
  });
  if (!workbook || workbook.revokedAt || workbook.owner.deletedAt || workbook.owner.status !== "active") return null;
  return workbook;
}
