export type ProviderRefundStatus = "pending" | "requires_action" | "succeeded" | "failed" | "canceled";

export function matchesFullRefund(
  refund: { amount: number; currency: string },
  payment: { amountMinor: number; currency: string },
) {
  return refund.amount === payment.amountMinor && refund.currency?.toLowerCase() === payment.currency.toLowerCase();
}

export function parseProviderRefundStatus(value: unknown): ProviderRefundStatus | null {
  return value === "pending" ||
    value === "requires_action" ||
    value === "succeeded" ||
    value === "failed" ||
    value === "canceled"
    ? value
    : null;
}

export function paymentStatusAfterRefund(providerStatus: ProviderRefundStatus) {
  if (providerStatus === "succeeded") return "refunded" as const;
  if (providerStatus === "pending" || providerStatus === "requires_action") return "refund_pending" as const;
  return "succeeded" as const;
}
