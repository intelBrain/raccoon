import { createHmac, timingSafeEqual } from "node:crypto";

export function paystackAmount(amountMinor: number, currency: string) {
  const code = currency.trim().toUpperCase();
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 100 || amountMinor > 100_000_000) return null;
  if (!/^[A-Z]{3}$/.test(code)) return null;
  return { amountMinor, currency: code };
}

export function paystackCheckoutUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "paystack.com" || url.hostname.endsWith(".paystack.com"));
  } catch {
    return false;
  }
}

export function verifyPaystackSignature(rawBody: string, header: string | null, secret: string) {
  if (!header || secret.length < 16) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  const actualBuffer = Buffer.from(header);
  const expectedBuffer = Buffer.from(expected);
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

export function parsePaystackEvent(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const event = body as { event?: unknown; data?: Record<string, unknown> };
  const data = event.data;
  if (!data) return null;
  const reference = typeof data.reference === "string" ? data.reference.trim() : "";
  const currency = typeof data.currency === "string" ? data.currency.trim().toUpperCase() : "";
  const status = data.status === "success" ? "success" : data.status === "failed" ? "failed" : null;
  if (!reference || reference.length > 100 || !status || !Number.isSafeInteger(data.amount) || !/^[A-Z]{3}$/.test(currency)) return null;
  if (event.event !== "charge.success" && event.event !== "charge.failed") return null;
  return { reference, amountMinor: Number(data.amount), currency, status: status as "success" | "failed" };
}

export async function initializePaystack(input: {
  secret: string;
  email: string;
  amountMinor: number;
  currency: string;
  reference: string;
  callbackUrl: string;
}) {
  const charge = paystackAmount(input.amountMinor, input.currency);
  if (!charge || input.secret.length < 16) throw new Error("Direct Connect is not configured.");
  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${input.secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: input.email,
      amount: charge.amountMinor,
      currency: charge.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const result = await response.json() as { status?: boolean; data?: { authorization_url?: string; reference?: string } };
  const authorizationUrl = result.data?.authorization_url ?? "";
  if (!response.ok || result.status !== true || !paystackCheckoutUrl(authorizationUrl)) {
    throw new Error("Direct Connect could not start the payment.");
  }
  return { authorizationUrl, reference: result.data?.reference || input.reference };
}

export async function verifyPaystackTransaction(secret: string, reference: string) {
  if (secret.length < 16 || !reference) return null;
  const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) return null;
  const result = await response.json() as { status?: boolean; data?: { status?: string; amount?: number; currency?: string; reference?: string } };
  const data = result.data;
  if (result.status !== true || !data || data.status !== "success" || data.reference !== reference) return null;
  if (!Number.isSafeInteger(data.amount) || typeof data.currency !== "string") return null;
  return { reference, amountMinor: Number(data.amount), currency: data.currency.toUpperCase(), status: "success" as const };
}
