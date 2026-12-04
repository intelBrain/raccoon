export const DEFAULT_DIRECT_CONNECT_FEE_MINOR = 3000;
export const MIN_DIRECT_CONNECT_FEE_MINOR = 500;
export const MAX_DIRECT_CONNECT_FEE_MINOR = 1_000_000;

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
