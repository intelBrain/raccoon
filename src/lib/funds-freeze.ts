export function fundsAreFrozen(attributesJson: string | null | undefined) {
  if (!attributesJson) return false;
  try {
    const parsed = JSON.parse(attributesJson) as { fundsFrozen?: unknown };
    return Boolean(parsed && typeof parsed === "object" && parsed.fundsFrozen === true);
  } catch {
    return false;
  }
}

export function withFundsFrozen(attributesJson: string | null | undefined, frozen: boolean) {
  let current: Record<string, unknown> = {};
  if (attributesJson) {
    try {
      const parsed = JSON.parse(attributesJson) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) current = { ...(parsed as Record<string, unknown>) };
    } catch {
      current = {};
    }
  }
  current.fundsFrozen = frozen;
  return JSON.stringify(current);
}

export const FUNDS_FROZEN_MESSAGE = "Your funds are frozen. The platform must unfreeze them before you can send money.";
