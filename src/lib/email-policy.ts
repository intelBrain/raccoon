import { domainToASCII } from "node:url";

const LOCAL_ATOM = /^[A-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i;

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim();
  if (email.length > 254 || /\s/.test(email)) return null;
  const separator = email.lastIndexOf("@");
  if (separator <= 0 || separator !== email.indexOf("@")) return null;
  const local = email.slice(0, separator);
  const inputDomain = email.slice(separator + 1);
  if (local.length > 64 || !LOCAL_ATOM.test(local)) return null;
  const domain = domainToASCII(inputDomain).toLowerCase();
  if (!domain || domain.length > 253 || !domain.includes(".")) return null;
  const labels = domain.split(".");
  if (labels.some((label) =>
    label.length === 0 ||
    label.length > 63 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label),
  )) {
    return null;
  }
  return `${local.toLowerCase()}@${domain}`;
}

export function isValidEmail(value: unknown): value is string {
  return normalizeEmail(value) !== null;
}
