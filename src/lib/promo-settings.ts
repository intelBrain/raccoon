export const BLACK_NOVEMBER_KEY = "black_november_promo";
export const CHRISTMAS_OFFER_KEY = "christmas_promo";
export const JANUARY_OFFER_KEY = "january_promo";
export const OFFER_IDS = ["black-november", "christmas", "january"] as const;
export type OfferId = (typeof OFFER_IDS)[number];
export const PROMO_CURRENCY = "USD";
const FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;
const MAX_CAMPAIGN_DAYS = 90;

export type BlackNovemberPromo = {
  enabled: boolean;
  title: string;
  message: string;
  originalPriceMinor: number;
  discountedPriceMinor: number;
  currency: typeof PROMO_CURRENCY;
  expiresAt: string;
};

export function defaultBlackNovemberPromo(now = new Date()): BlackNovemberPromo {
  return {
    enabled: true,
    title: "Black November",
    message: "Meet the right people for less. Your next opportunity starts with a direct connection.",
    originalPriceMinor: 3000,
    discountedPriceMinor: 1999,
    currency: PROMO_CURRENCY,
    expiresAt: new Date(now.getTime() + FIFTEEN_DAYS_MS).toISOString(),
  };
}

function priceInMinorUnits(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,5}(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount >= 100 && amount <= 1_000_000 ? amount : null;
}

export function parseBlackNovemberInput(
  input: unknown,
  now = new Date(),
): BlackNovemberPromo | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const message = typeof value.message === "string" ? value.message.trim() : "";
  const originalPriceMinor = priceInMinorUnits(value.originalPrice);
  const discountedPriceMinor = priceInMinorUnits(value.discountedPrice);
  const expiresAt = typeof value.expiresAt === "string" ? new Date(value.expiresAt) : null;
  const enabled = value.enabled === true || value.enabled === "true";
  if (
    title.length < 3 || title.length > 80 ||
    message.length < 10 || message.length > 300 ||
    originalPriceMinor === null ||
    discountedPriceMinor === null ||
    discountedPriceMinor >= originalPriceMinor ||
    !expiresAt || !Number.isFinite(expiresAt.getTime()) ||
    expiresAt.getTime() <= now.getTime() ||
    expiresAt.getTime() > now.getTime() + MAX_CAMPAIGN_DAYS * 24 * 60 * 60 * 1000
  ) {
    return null;
  }
  return {
    enabled,
    title,
    message,
    originalPriceMinor,
    discountedPriceMinor,
    currency: PROMO_CURRENCY,
    expiresAt: expiresAt.toISOString(),
  };
}

export function parseBlackNovemberPayload(payload: string, enabled: boolean, now = new Date()): BlackNovemberPromo {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    throw new Error("The Black November settings contain invalid JSON.");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The Black November settings are invalid.");
  }
  const data = value as Record<string, unknown>;
  const promo = parseBlackNovemberInput({
    ...data,
    enabled,
    originalPrice: typeof data.originalPriceMinor === "number" ? (data.originalPriceMinor / 100).toFixed(2) : "",
    discountedPrice: typeof data.discountedPriceMinor === "number" ? (data.discountedPriceMinor / 100).toFixed(2) : "",
  }, now);
  if (!promo) throw new Error("The Black November settings need administrator review.");
  return promo;
}

export function isBlackNovemberActive(promo: BlackNovemberPromo, now = new Date()) {
  return promo.enabled && new Date(promo.expiresAt).getTime() > now.getTime();
}

export function isOfferId(value: string): value is OfferId {
  return (OFFER_IDS as readonly string[]).includes(value);
}

export function offerKey(id: OfferId) {
  if (id === "christmas") return CHRISTMAS_OFFER_KEY;
  if (id === "january") return JANUARY_OFFER_KEY;
  return BLACK_NOVEMBER_KEY;
}

export function defaultSeasonalOffer(id: OfferId, now = new Date()): BlackNovemberPromo {
  if (id === "black-november") return defaultBlackNovemberPromo(now);
  const christmas = id === "christmas";
  return {
    enabled: false,
    title: christmas ? "Christmas offer" : "January start",
    message: christmas
      ? "A festive price on Direct Connect. Pay less to raise your chance of being chosen before the year ends."
      : "Begin the year with a lower Direct Connect price and a clearer path to the next project.",
    originalPriceMinor: 3000,
    discountedPriceMinor: christmas ? 1499 : 1799,
    currency: PROMO_CURRENCY,
    expiresAt: new Date(now.getTime() + (christmas ? 20 : 30) * 24 * 60 * 60 * 1000).toISOString(),
  };
}

export function readPromoRecord(payload: string, enabled: boolean): BlackNovemberPromo | null {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const title = typeof data.title === "string" ? data.title.trim() : "";
  const message = typeof data.message === "string" ? data.message.trim() : "";
  const originalPriceMinor = typeof data.originalPriceMinor === "number" ? data.originalPriceMinor : null;
  const discountedPriceMinor = typeof data.discountedPriceMinor === "number" ? data.discountedPriceMinor : null;
  const expiresAt = typeof data.expiresAt === "string" ? new Date(data.expiresAt) : null;
  if (
    title.length < 3 || title.length > 80 ||
    message.length < 10 || message.length > 300 ||
    originalPriceMinor === null || discountedPriceMinor === null ||
    !Number.isSafeInteger(originalPriceMinor) || !Number.isSafeInteger(discountedPriceMinor) ||
    discountedPriceMinor < 100 || originalPriceMinor > 1_000_000 ||
    discountedPriceMinor >= originalPriceMinor ||
    !expiresAt || !Number.isFinite(expiresAt.getTime())
  ) return null;
  return {
    enabled,
    title,
    message,
    originalPriceMinor,
    discountedPriceMinor,
    currency: PROMO_CURRENCY,
    expiresAt: expiresAt.toISOString(),
  };
}

export function formatPrice(minor: number) {
  return (minor / 100).toFixed(2);
}
