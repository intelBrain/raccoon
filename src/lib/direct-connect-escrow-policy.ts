export const FEE_WITH_PLATFORM = ["held", "active", "hired"] as const;

export function feeIsWithPlatform(status: string) {
  return (FEE_WITH_PLATFORM as readonly string[]).includes(status);
}

export function nextFeeStatus(current: string, action: "pay" | "confirm" | "release") {
  if (action === "pay" && current === "pending_payment") return "awaiting_confirmation";
  if (action === "confirm" && current === "awaiting_confirmation") return "awaiting_release";
  if (action === "release" && current === "awaiting_release") return "held";
  return null;
}
