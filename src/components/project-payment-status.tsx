import { ProjectMoney } from "@/components/project-money";
import { escrowStatusLabel, type EscrowStatus } from "@/lib/project-loop";

export async function ProjectPaymentStatus({
  amountMinor,
  currency,
  status,
  configured,
  releaseSource = null,
}: {
  amountMinor: number;
  currency: string;
  status: EscrowStatus | null;
  configured: boolean;
  releaseSource?: string | null;
}) {
  const label = status ? escrowStatusLabel(status) : "Awaiting payment";
  const showUnconfigured = !configured && status !== "held" && status !== "released";
  return (
    <div className="grid gap-2">
      <p className="text-sm">
        <ProjectMoney amountMinor={amountMinor} currency={currency} />
        <span className="font-semibold"> · {label}</span>
      </p>
      {showUnconfigured ? (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Payment is not configured. The talent has not been paid.
        </p>
      ) : null}
      {configured && status === "awaiting_payment" ? (
        <p className="text-sm text-slate-600">Awaiting payment. Funds are held after Paystack confirms the charge.</p>
      ) : null}
      {status === "held" ? (
        <p className="text-sm text-slate-600">Held. Paystack confirmed this payment. It is released only after both sides mark the project complete.</p>
      ) : null}
      {status === "released" && releaseSource === "administrator" ? (
        <p className="text-sm text-emerald-800">Released by an administrator. This is not a Paystack confirmation.</p>
      ) : null}
      {status === "released" && releaseSource !== "administrator" ? (
        <p className="text-sm text-emerald-800">Released. Paystack confirmed the payment, and a verified portfolio item was added.</p>
      ) : null}
      {status === "refunded" ? (
        <p className="text-sm text-amber-900">Recorded as refunded. The provider was not contacted for this record, and the talent has not been marked paid.</p>
      ) : null}
      {status === "failed" ? (
        <p className="text-sm text-rose-800">Failed. Paystack did not confirm this payment. The talent has not been paid.</p>
      ) : null}
    </div>
  );
}
