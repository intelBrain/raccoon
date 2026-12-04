import type { EscrowStatus, ProjectStatus } from "./project-loop.ts";

export const ADMIN_PAGE_SIZE = 25;
export const COMMISSION_BPS_KEY = "platform.commission_bps";
export const PAYOUT_CURRENCIES_KEY = "platform.payout_currencies";
export const NOTIFICATION_TEMPLATES_KEY = "platform.notification_templates";
export const DEFAULT_COMMISSION_BPS = 0;
export const MAX_COMMISSION_BPS = 2000;

export const ADMIN_RELEASE_LABEL = "Released by an administrator";

export const NOTIFICATION_TEMPLATE_KEYS = ["account_notice", "dispute_opened", "payment_update"] as const;
export type NotificationTemplateKey = (typeof NOTIFICATION_TEMPLATE_KEYS)[number];

export type NotificationTemplate = {
  key: NotificationTemplateKey;
  label: string;
  subject: string;
  body: string;
};

export const DEFAULT_NOTIFICATION_TEMPLATES: readonly NotificationTemplate[] = [
  {
    key: "account_notice",
    label: "Account notice",
    subject: "Your Raccoon account",
    body: "Hello {{name}},\n\nThere is an update on your account.\n\n{{detail}}",
  },
  {
    key: "dispute_opened",
    label: "Dispute opened",
    subject: "A dispute was opened",
    body: "A dispute was opened on {{project}}.\n\nReason: {{reason}}",
  },
  {
    key: "payment_update",
    label: "Payment update",
    subject: "Payment update",
    body: "A payment record was updated.\n\n{{detail}}",
  },
];

const TEMPLATE_LABELS: Record<NotificationTemplateKey, string> = {
  account_notice: "Account notice",
  dispute_opened: "Dispute opened",
  payment_update: "Payment update",
};

export type MoneyTone = "good" | "pending" | "issue" | "neutral";

export type MoneyLabel = {
  key: "pending" | "completed" | "refunded" | "failed" | "awaiting" | "held" | "released";
  label: string;
  tone: MoneyTone;
};

export function adminMoneyLabel(kind: "payment" | "escrow", status: string, releaseSource?: string | null): MoneyLabel {
  if (kind === "escrow") {
    if (status === "released" && releaseSource === "administrator") {
      return { key: "released", label: ADMIN_RELEASE_LABEL, tone: "good" };
    }
    if (status === "released") return { key: "released", label: "Released", tone: "good" };
    if (status === "awaiting_payment") return { key: "awaiting", label: "Awaiting", tone: "pending" };
    if (status === "held") return { key: "held", label: "Held", tone: "pending" };
    if (status === "failed") return { key: "failed", label: "Failed", tone: "issue" };
    if (status === "refunded") return { key: "refunded", label: "Refunded", tone: "neutral" };
    return { key: "pending", label: "Pending", tone: "pending" };
  }
  if (status === "succeeded") return { key: "completed", label: "Completed", tone: "good" };
  if (status === "refunded") return { key: "refunded", label: "Refunded", tone: "neutral" };
  if (status === "failed") return { key: "failed", label: "Failed", tone: "issue" };
  return { key: "pending", label: "Pending", tone: "pending" };
}

export type ForceCloseInput = {
  projectStatus: ProjectStatus;
  escrowStatus: EscrowStatus | null;
  hasPortfolio: boolean;
};

export type ForceCloseDecision = {
  allow: boolean;
  releasePayment: false;
  createPortfolio: false;
  nextProjectStatus: "cancelled";
  nextEscrowStatus: EscrowStatus | null;
  reason: string;
};

export function forceCloseDecision(input: ForceCloseInput): ForceCloseDecision {
  if (input.projectStatus === "cancelled") {
    return {
      allow: false,
      releasePayment: false,
      createPortfolio: false,
      nextProjectStatus: "cancelled",
      nextEscrowStatus: input.escrowStatus,
      reason: "This project is already cancelled. Escrow was not released and no outcome card was created.",
    };
  }
  return {
    allow: true,
    releasePayment: false,
    createPortfolio: false,
    nextProjectStatus: "cancelled",
    nextEscrowStatus: input.escrowStatus,
    reason: "The project is cancelled. Escrow was not released and no outcome card was created.",
  };
}

export type AdminReleaseInput = {
  projectStatus: ProjectStatus;
  escrowStatus: EscrowStatus | null;
  employerMarked: boolean;
  seekerMarked: boolean;
  hasPortfolio: boolean;
};

export type AdminReleaseDecision = {
  allow: boolean;
  releasePayment: boolean;
  createPortfolio: boolean;
  label: typeof ADMIN_RELEASE_LABEL | null;
  reason: string;
};

export function adminReleaseDecision(input: AdminReleaseInput): AdminReleaseDecision {
  const refused = (reason: string): AdminReleaseDecision => ({
    allow: false,
    releasePayment: false,
    createPortfolio: false,
    label: null,
    reason,
  });
  if (!input.employerMarked || !input.seekerMarked) {
    return refused("Both the business and the talent must mark the project complete before an administrator can release escrow.");
  }
  if (input.projectStatus === "cancelled") {
    return refused("This project was cancelled. Escrow was not released and no outcome card was created.");
  }
  if (!input.escrowStatus) {
    return refused("This project has no escrow to release.");
  }
  if (input.escrowStatus === "refunded") {
    return refused("This payment is recorded as refunded. It was not released and no outcome card was created.");
  }
  if (input.escrowStatus === "released") {
    return refused("This escrow is already released.");
  }
  return {
    allow: true,
    releasePayment: true,
    createPortfolio: true,
    label: ADMIN_RELEASE_LABEL,
    reason: "Released by an administrator. This is not a Paystack confirmation. An outcome card was created.",
  };
}

export type AdminRefundDecision = {
  allow: boolean;
  nextStatus: "refunded";
  createPortfolio: false;
  markTalentPaid: false;
  callProvider: false;
  reason: string;
};

export function adminRefundDecision(input: { status: string; hasPortfolio: boolean }): AdminRefundDecision {
  if (input.status === "refunded") {
    return {
      allow: false,
      nextStatus: "refunded",
      createPortfolio: false,
      markTalentPaid: false,
      callProvider: false,
      reason: "This payment is already recorded as refunded. No outcome card was created.",
    };
  }
  return {
    allow: true,
    nextStatus: "refunded",
    createPortfolio: false,
    markTalentPaid: false,
    callProvider: false,
    reason: input.hasPortfolio
      ? "Recorded as refunded. The provider was not contacted, the talent was not marked paid, and no outcome card was created. An existing card was left unchanged."
      : "Recorded as refunded. The provider was not contacted, the talent was not marked paid, and no outcome card was created.",
  };
}

export function markResolvedDecision(input: { alreadyResolved: boolean }) {
  if (input.alreadyResolved) {
    return { allow: false, changesMoney: false as const, reason: "This issue is already marked resolved. No money was moved." };
  }
  return { allow: true, changesMoney: false as const, reason: "The operational issue is closed. The amount and payment status are unchanged." };
}

export type DisputeResolutionKind = "release" | "refund" | "partial" | "close";

export function resolveDisputeDecision(input: {
  resolution: DisputeResolutionKind;
  employerMarked: boolean;
  seekerMarked: boolean;
  escrowStatus: EscrowStatus | null;
  projectStatus: ProjectStatus;
  hasPortfolio: boolean;
  partialAmountMinor?: number | null;
  partialCurrency?: string | null;
  alsoRelease?: boolean;
}) {
  if (input.resolution === "close") {
    return {
      allow: true,
      releasePayment: false,
      createPortfolio: false,
      refund: false,
      changesMoney: false,
      storePartial: false,
      reason: "Dispute closed. No money was moved and no outcome card was created.",
    };
  }
  if (input.resolution === "refund") {
    const refund = adminRefundDecision({ status: input.escrowStatus ?? "pending", hasPortfolio: input.hasPortfolio });
    return {
      allow: refund.allow,
      releasePayment: false,
      createPortfolio: false,
      refund: refund.allow,
      changesMoney: refund.allow,
      storePartial: false,
      reason: refund.reason,
    };
  }
  if (input.resolution === "partial") {
    if (!input.partialAmountMinor || !input.partialCurrency) {
      return {
        allow: false,
        releasePayment: false,
        createPortfolio: false,
        refund: false,
        changesMoney: false,
        storePartial: false,
        reason: "Enter the partial amount in minor units and a 3-letter currency code.",
      };
    }
    if (!input.alsoRelease) {
      return {
        allow: true,
        releasePayment: false,
        createPortfolio: false,
        refund: false,
        changesMoney: false,
        storePartial: true,
        reason: "Partial settlement recorded. Escrow was not released and no outcome card was created.",
      };
    }
    const release = adminReleaseDecision({
      projectStatus: input.projectStatus,
      escrowStatus: input.escrowStatus,
      employerMarked: input.employerMarked,
      seekerMarked: input.seekerMarked,
      hasPortfolio: input.hasPortfolio,
    });
    return {
      allow: release.allow,
      releasePayment: release.releasePayment,
      createPortfolio: release.createPortfolio,
      refund: false,
      changesMoney: release.releasePayment,
      storePartial: release.allow,
      reason: release.allow
        ? "Partial settlement recorded and escrow was released by an administrator. An outcome card was created."
        : release.reason,
    };
  }
  const release = adminReleaseDecision({
    projectStatus: input.projectStatus,
    escrowStatus: input.escrowStatus,
    employerMarked: input.employerMarked,
    seekerMarked: input.seekerMarked,
    hasPortfolio: input.hasPortfolio,
  });
  return {
    allow: release.allow,
    releasePayment: release.releasePayment,
    createPortfolio: release.createPortfolio,
    refund: false,
    changesMoney: release.releasePayment,
    storePartial: false,
    reason: release.reason,
  };
}

export type DeleteTarget = {
  id: string;
  role: string;
  department: string | null;
  email: string;
  deletedAt: string | null;
};

export function isLivePlatformAdmin(user: { role: string; department: string | null | undefined; deletedAt: string | null | undefined }) {
  return user.role === "admin" && !user.department && !user.deletedAt;
}

export function deleteAccountDecision(input: {
  actorIsPlatformAdmin: boolean;
  target: DeleteTarget;
  confirmEmail: string;
  livePlatformAdminCount: number;
}) {
  if (!input.actorIsPlatformAdmin) {
    return { allow: false, reason: "Only a platform administrator can delete an account." };
  }
  const typed = input.confirmEmail.trim().toLowerCase();
  const expected = input.target.email.trim().toLowerCase();
  if (!typed || typed !== expected) {
    return { allow: false, reason: "Type the account email to confirm deletion." };
  }
  if (input.target.deletedAt) {
    return { allow: false, reason: "This account is already deleted." };
  }
  if (isLivePlatformAdmin(input.target) && input.livePlatformAdminCount <= 1) {
    return { allow: false, reason: "The last platform administrator cannot be deleted." };
  }
  return { allow: true, reason: "The account is deleted. They cannot sign in. Payments and projects stay on record." };
}

export function manualVerificationNoteDecision(input: { actorIsPlatformAdmin: boolean; note: string }) {
  if (!input.actorIsPlatformAdmin) {
    return { allow: false, setsKyc: false as const, createsCard: false as const, note: "", reason: "Only a platform administrator can add this note." };
  }
  const note = input.note.trim().replace(/\s+/g, " ");
  if (note.length < 3 || note.length > 500) {
    return { allow: false, setsKyc: false as const, createsCard: false as const, note: "", reason: "Enter a note between 3 and 500 characters." };
  }
  return {
    allow: true,
    setsKyc: false as const,
    createsCard: false as const,
    note,
    reason: "The note was saved on the account. Verification status was not changed and no outcome card was created.",
  };
}

export function parseCommissionBps(value: unknown) {
  const raw = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : Number.NaN;
  if (!Number.isInteger(raw) || raw < 0 || raw > MAX_COMMISSION_BPS) {
    throw new Error("Commission must be a whole number from 0 to 2000 basis points.");
  }
  return raw;
}

export function parsePayoutCurrencies(value: unknown) {
  const source = Array.isArray(value) ? value.join(",") : typeof value === "string" ? value : "";
  const codes: string[] = [];
  const seen = new Set<string>();
  for (const part of source.split(/[\s,]+/)) {
    const code = part.trim().toUpperCase();
    if (!code) continue;
    if (!/^[A-Z]{3}$/.test(code)) throw new Error("Each payout currency must be a 3-letter code.");
    if (seen.has(code)) continue;
    seen.add(code);
    codes.push(code);
  }
  if (codes.length > 12) throw new Error("List at most 12 payout currencies.");
  return codes;
}

export function parsePartialSettlement(amount: unknown, currency: unknown) {
  const raw = typeof amount === "number" ? String(amount) : typeof amount === "string" ? amount.trim() : "";
  if (!/^\d+$/.test(raw)) throw new Error("Enter the partial amount as a whole number of minor units, such as cents.");
  const minor = Number(raw);
  if (!Number.isSafeInteger(minor) || minor < 1 || minor > 100_000_000_00) {
    throw new Error("Enter the partial amount as a whole number of minor units, such as cents.");
  }
  const code = typeof currency === "string" ? currency.trim().toUpperCase() : "";
  if (!/^[A-Z]{3}$/.test(code)) throw new Error("Enter a 3-letter currency code. No exchange rate is applied.");
  return { partialAmountMinor: minor, partialCurrency: code };
}

export function parseOutcomeEdit(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > 280) throw new Error("Enter an outcome summary of 1 to 280 characters.");
  return text;
}

export function parseDisputeReason(value: unknown) {
  const reason = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (reason.length < 8 || reason.length > 500) throw new Error("Enter a reason between 8 and 500 characters.");
  return reason;
}

function templateText(value: unknown, max: number, label: string) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > max) throw new Error(`${label} must be 1 to ${max} characters.`);
  return text;
}

export function parseNotificationTemplates(input: Record<NotificationTemplateKey, { subject: unknown; body: unknown }>) {
  return NOTIFICATION_TEMPLATE_KEYS.map((key) => {
    const subject = templateText(input[key]?.subject, 120, "Subject");
    if (/[\r\n]/.test(subject)) throw new Error("The subject must be a single line.");
    const body = templateText(input[key]?.body, 2000, "Body");
    return { key, label: TEMPLATE_LABELS[key], subject, body };
  });
}

export function renderNotificationTemplate(body: string, vars: Record<string, string>) {
  return body.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_match, key: string) => {
    const value = vars[key];
    return typeof value === "string" ? value.slice(0, 500) : "";
  });
}

const SECRET_KEY = /password|secret|token|authorization|cookie|smtp|api[-_]?key|bytes|contentbase64|filedata|storagepath/i;

export function sanitizeAuditMetadata(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (SECRET_KEY.test(key)) continue;
    if (typeof entry === "string") {
      if (entry.length > 500) continue;
      clean[key] = entry;
    } else if (typeof entry === "number" && Number.isFinite(entry)) clean[key] = entry;
    else if (typeof entry === "boolean" || entry === null) clean[key] = entry;
  }
  return clean;
}

export function auditMetadataSummary(raw: string) {
  try {
    const clean = sanitizeAuditMetadata(JSON.parse(raw) as unknown);
    const text = JSON.stringify(clean);
    if (text === "{}") return "";
    return text.length > 180 ? `${text.slice(0, 177)}...` : text;
  } catch {
    return "";
  }
}

export function oneParam(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] ?? "" : value ?? "";
  return raw.trim();
}

export function parsePage(value: string | string[] | undefined) {
  const page = Number(oneParam(value));
  if (!Number.isInteger(page) || page < 1 || page > 100_000) return 1;
  return page;
}

export function parseSortDir(value: string | string[] | undefined): "asc" | "desc" {
  return oneParam(value) === "asc" ? "asc" : "desc";
}

export function parseFilterDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function endOfFilterDate(value: string) {
  const start = parseFilterDate(value);
  if (!start) return null;
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

export function parseFilterAmountMinor(value: string) {
  const raw = value.trim();
  if (!raw) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) return null;
  return minor;
}

export function adminHref(path: string, current: Record<string, string | undefined>, overrides: Record<string, string | null | undefined>) {
  const params = new URLSearchParams();
  const merged: Record<string, string | null | undefined> = { ...current };
  for (const [key, value] of Object.entries(overrides)) merged[key] = value;
  for (const [key, value] of Object.entries(merged)) {
    if (!value) continue;
    params.set(key, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function adminReturnPath(value: unknown, fallback = "/admin") {
  if (typeof value !== "string") return fallback;
  const path = value.trim();
  if (!path.startsWith("/admin")) return fallback;
  if (path.startsWith("//") || path.includes("://") || path.includes("\\") || path.includes("\n")) return fallback;
  if (path.length > 300) return fallback;
  return path;
}

export function safeFlash(value: string | undefined) {
  return (value ?? "").replace(/[\u0000-\u001F]+/g, " ").trim().slice(0, 300);
}

export function addRevenue(rows: { currency: string; amountMinor: number }[]) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const code = row.currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || !Number.isSafeInteger(row.amountMinor)) continue;
    totals.set(code, (totals.get(code) ?? 0) + row.amountMinor);
  }
  return [...totals.entries()]
    .map(([currency, amountMinor]) => ({ currency, amountMinor }))
    .sort((left, right) => left.currency.localeCompare(right.currency));
}

export function sortToggle(currentSort: string, currentDir: "asc" | "desc", column: string): "asc" | "desc" {
  if (currentSort !== column) return "asc";
  return currentDir === "asc" ? "desc" : "asc";
}

export function pageWindow(page: number, total: number, size = ADMIN_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages);
  const start = total === 0 ? 0 : (current - 1) * size + 1;
  const end = Math.min(total, current * size);
  return { page: current, pages, start, end, skip: (current - 1) * size };
}
