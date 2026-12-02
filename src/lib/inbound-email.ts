import { createHmac, timingSafeEqual } from "node:crypto";
import { domainToASCII } from "node:url";
import { isDepartmentId, type DepartmentId } from "./department-types.ts";
import { normalizeEmail } from "./email-policy.ts";

const SIGNATURE_WINDOW_MS = 5 * 60 * 1000;

export function verifyInboundEmailSignature(
  rawBody: string,
  timestamp: string,
  signature: string,
  secret: string,
  now = Date.now(),
) {
  if (secret.length < 32 || !/^\d{10}$/.test(timestamp) || !/^sha256=[\da-f]{64}$/i.test(signature)) return false;
  const timestampMs = Number(timestamp) * 1000;
  if (Math.abs(now - timestampMs) > SIGNATURE_WINDOW_MS) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest();
  const provided = Buffer.from(signature.slice("sha256=".length), "hex");
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export function signInboundEmailBody(rawBody: string, timestamp: string, secret: string) {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")}`;
}

export function departmentForInboxAddress(value: unknown, configuredDomain: string): DepartmentId | null {
  const domain = domainToASCII(configuredDomain.trim()).toLowerCase();
  if (!domain || !normalizeEmail(`inbox@${domain}`)) return null;
  const address = normalizeEmail(value);
  if (!address) return null;
  const separator = address.lastIndexOf("@");
  if (address.slice(separator + 1) !== domain) return null;

  const alias = address.slice(0, separator);
  const department = alias as DepartmentId;
  if (isDepartmentId(department)) return department;
  if (alias === "service" || alias === "support") return "it";
  if (alias === "info") return "human-resources";
  return null;
}
