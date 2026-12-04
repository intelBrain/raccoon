import { isBlackNovemberActive, type BlackNovemberPromo } from "./promo-settings.ts";

export type PricingInput = {
  seniority: string;
  location: string;
  demand: "low" | "medium" | "high";
  userTier: "free" | "plus" | "pro";
  currency: string;
  promo?: BlackNovemberPromo | null;
  baseFeeMinor?: number;
};

export type FeeBreakdown = {
  base: number;
  seniorityMultiplier: number;
  locationMultiplier: number;
  demandMultiplier: number;
  tierDiscount: number;
  totalMinor: number;
  currency: string;
  lines: { label: string; amount: number }[];
};

const SENIORITY: Record<string, number> = {
  intern: 0.6,
  junior: 0.8,
  mid: 1,
  senior: 1.35,
  lead: 1.6,
  executive: 2,
};

const LOCATION: Record<string, number> = {
  KE: 0.55,
  NG: 0.6,
  GH: 0.6,
  ZA: 0.75,
  US: 1.2,
  GB: 1.15,
  remote: 1,
};

export function quoteConnection(input: PricingInput): FeeBreakdown {
  const base = input.baseFeeMinor ?? 3000;
  const seniorityMultiplier = SENIORITY[input.seniority] ?? 1;
  const locationMultiplier = LOCATION[input.location] ?? 1;
  const demandMultiplier = input.demand === "high" ? 1.25 : input.demand === "low" ? 0.9 : 1;
  const tierDiscount = input.userTier === "pro" ? 0.5 : input.userTier === "plus" ? 0.8 : 1;
  const raw = Math.round(base * seniorityMultiplier * locationMultiplier * demandMultiplier);
  const standardTotalMinor = Math.max(500, Math.round(raw * tierDiscount));
  const promoPriceMinor = input.promo?.discountedPriceMinor;
  const promoActive = input.currency.toUpperCase() === "USD" &&
    input.promo !== undefined &&
    input.promo !== null &&
    isBlackNovemberActive(input.promo);
  const totalMinor = promoActive && promoPriceMinor !== undefined
    ? Math.min(standardTotalMinor, promoPriceMinor)
    : standardTotalMinor;
  const lines = [
    { label: "Base connection fee", amount: base },
    { label: "Seniority adjustment", amount: Math.round(base * seniorityMultiplier) - base },
    { label: "Market adjustment", amount: Math.round(raw - base * seniorityMultiplier) },
    { label: "Plan discount", amount: standardTotalMinor - raw },
    ...(promoActive && promoPriceMinor !== undefined && totalMinor < standardTotalMinor
      ? [{ label: "Black November discount", amount: totalMinor - standardTotalMinor }]
      : []),
  ];
  return {
    base,
    seniorityMultiplier,
    locationMultiplier,
    demandMultiplier,
    tierDiscount,
    totalMinor,
    currency: input.currency,
    lines,
  };
}

export function demandFromViews(views: number): "low" | "medium" | "high" {
  if (views > 80) return "high";
  if (views < 10) return "low";
  return "medium";
}
