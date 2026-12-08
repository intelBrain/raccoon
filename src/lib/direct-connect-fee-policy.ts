export const DEFAULT_DIRECT_CONNECT_FEE_MINOR = 3000;
export const MIN_DIRECT_CONNECT_FEE_MINOR = 500;
export const MAX_DIRECT_CONNECT_FEE_MINOR = 1_000_000;
export const PROJECT_SALARY_SHARE_BPS = 500;
const MAX_CHARGE_MINOR = 100_000_000;
const MAX_PAID_MINOR = 2_000_000_000;

export function parseDirectConnectFee(value: unknown) {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (
    !Number.isSafeInteger(minor) ||
    minor < MIN_DIRECT_CONNECT_FEE_MINOR ||
    minor > MAX_DIRECT_CONNECT_FEE_MINOR
  ) return null;
  return minor;
}

export function applicationBaseQuote(baseFeeMinor: number, currency: string) {
  const code = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return null;
  if (!Number.isSafeInteger(baseFeeMinor) || baseFeeMinor < 100 || baseFeeMinor > MAX_CHARGE_MINOR) return null;
  return {
    baseFeeMinor,
    totalMinor: baseFeeMinor,
    currency: code,
    lines: [{ label: "Base fee", amount: baseFeeMinor }],
  };
}

export function projectDirectConnectQuote(baseFeeMinor: number, budgetMinor: number, currency: string) {
  if (!Number.isSafeInteger(budgetMinor) || budgetMinor < 0) return null;
  return applicationBaseQuote(baseFeeMinor, currency);
}

export function jobPayMinor(salaryMin: number | null, salaryMax: number | null) {
  const major = salaryMax ?? salaryMin;
  if (major === null || !Number.isSafeInteger(major) || major <= 0) return null;
  const minor = major * 100;
  if (!Number.isSafeInteger(minor) || minor > MAX_PAID_MINOR) return null;
  return minor;
}

export function successFeeQuote(paidMinor: number, currency: string) {
  const code = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return null;
  if (!Number.isSafeInteger(paidMinor) || paidMinor <= 0 || paidMinor > MAX_PAID_MINOR) return null;
  const feeMinor = Math.round((paidMinor * PROJECT_SALARY_SHARE_BPS) / 10_000);
  if (!Number.isSafeInteger(feeMinor) || feeMinor < 100 || feeMinor > MAX_CHARGE_MINOR) return null;
  return { paidMinor, feeMinor, currency: code };
}
