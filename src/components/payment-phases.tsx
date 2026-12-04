"use client";

import { useEffect, useState } from "react";

const STEPS = ["Enter PIN", "Payment authentication", "Verified"] as const;

export function PaymentPhases({
  connectionId,
  initialPhase,
  statusPath,
  continueHref,
}: {
  connectionId: string;
  initialPhase: string;
  statusPath: string;
  continueHref: string;
}) {
  const [phase, setPhase] = useState(initialPhase);
  const [open, setOpen] = useState(initialPhase === "verified");

  useEffect(() => {
    let stopped = false;
    async function poll() {
      try {
        const response = await fetch(`${statusPath}?connection=${encodeURIComponent(connectionId)}`, { cache: "no-store" });
        if (!response.ok) return;
        const result = await response.json() as { phase?: string };
        if (stopped || !result.phase) return;
        setPhase(result.phase);
        if (result.phase === "verified") setOpen(true);
      } catch {
        // Keep the last phase confirmed by the server.
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 3000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [connectionId, statusPath]);

  const complete = phase === "verified";
  return (
    <div className="mt-6">
      <ol className="grid gap-3 sm:grid-cols-3" aria-label="Payment progress">
        {STEPS.map((label) => (
          <li key={label} className={`payment-step${complete ? " is-complete" : ""}`}>
            {label}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        {phase === "failed"
          ? "Paystack reported that this payment did not succeed."
          : "Enter the PIN or OTP on the Paystack page, not on Raccoon. These steps turn green together when the signed Paystack webhook matches the amount, currency, and reference."}
      </p>
      {open ? (
        <div role="dialog" aria-modal="true" aria-labelledby="payment-ready-title" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4">
          <div className="payment-ready">
            <p id="payment-ready-title" className="text-2xl font-semibold">You&apos;re all set</p>
            <p className="mt-2 text-sm text-[var(--secondary)]">Your Direct Connect payment is verified.</p>
            <a className="button-primary mt-5 inline-flex rounded-xl px-4 py-2 text-sm font-semibold" href={continueHref}>Continue</a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
