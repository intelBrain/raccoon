import { createHmac, timingSafeEqual } from "node:crypto";

export const MPESA_WEBHOOK_STATUSES = ["pin_accepted", "authenticated", "succeeded", "failed"] as const;
export type MpesaWebhookStatus = (typeof MPESA_WEBHOOK_STATUSES)[number];

export type MpesaWebhookEvent = {
  connectionId: string;
  status: MpesaWebhookStatus;
  amountMinor: number;
  currency: string;
  receipt: string | null;
};

export function verifyMpesaWebhookSignature(rawBody: string, header: string | null, secret: string) {
  if (!header?.startsWith("sha256=") || secret.length < 32) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const actual = header.slice("sha256=".length);
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

export function parseMpesaWebhook(body: unknown): MpesaWebhookEvent | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const value = body as Record<string, unknown>;
  const connectionId = typeof value.connectionId === "string" ? value.connectionId.trim() : "";
  const status = value.status;
  const currency = typeof value.currency === "string" ? value.currency.trim().toUpperCase() : "";
  const receipt = typeof value.receipt === "string" && value.receipt.trim() ? value.receipt.trim() : null;
  if (!connectionId || connectionId.length > 80 || !MPESA_WEBHOOK_STATUSES.includes(status as MpesaWebhookStatus)) return null;
  if (!Number.isSafeInteger(value.amountMinor) || Number(value.amountMinor) <= 0 || currency.length !== 3) return null;
  return { connectionId, status: status as MpesaWebhookStatus, amountMinor: Number(value.amountMinor), currency, receipt };
}
