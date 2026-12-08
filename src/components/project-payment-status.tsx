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
  const label = status ? escrowStatusLabel(status) : "Payment due";
  const tone = status === "released" ? "is-good" : status === "failed" ? "is-issue" : status === "refunded" || status === "held" || status === "awaiting_payment" || !status ? "is-pending" : "is-neutral";
  const showUnconfigured = !configured && status !== "held" && status !== "released";
  return (
    <div className="grid gap-2">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <ProjectMoney amountMinor={amountMinor} currency={currency} />
        <span className={`status-badge ${tone}`}>{label}</span>
      </p>
      {showUnconfigured ? (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Payment is not configured. The talent has not been paid.
        </p>
      ) : null}
      {configured && status === "awaiting_payment" ? (
        <p className="text-sm text-slate-600">Awaiting payment. Funds are held after Direct Connect confirms the charge.</p>
      ) : null}
      {status === "held" ? (
        <p className="text-sm text-slate-600">Held. Direct Connect confirmed this payment. It is released only after both sides mark the project complete.</p>
      ) : null}
      {status === "released" && releaseSource === "administrator" ? (
        <p className="text-sm text-emerald-800">Released by an administrator.</p>
      ) : null}
      {status === "released" && releaseSource !== "administrator" ? (
        <p className="text-sm text-emerald-800">Released. Direct Connect confirmed the payment, and a verified portfolio item was added.</p>
      ) : null}
      {status === "refunded" ? (
        <p className="text-sm text-amber-900">Recorded as refunded. The provider was not contacted for this record, and the talent has not been marked paid.</p>
      ) : null}
      {status === "failed" ? (
        <p className="text-sm text-rose-800">Failed. Direct Connect did not confirm this payment. The talent has not been paid.</p>
      ) : null}
    </div>
  );
}
