"use client";

import { useEffect, useState } from "react";

const STEPS = [
  { label: "Enter PIN" },
  { label: "Payment authentication" },
  { label: "Verified" },
] as const;

const RANK: Record<string, number> = {
  awaiting_pin: 0,
  pin_entered: 1,
  authenticated: 2,
  verified: 3,
  failed: -1,
};

export function MpesaPaymentProgress({ connectionId, initialPhase }: { connectionId: string; initialPhase: string }) {
  const [phase, setPhase] = useState(initialPhase);
  const [open, setOpen] = useState(initialPhase === "verified");

  useEffect(() => {
    let stopped = false;
    async function poll() {
      try {
        const response = await fetch(`/api/payments/mpesa/status?connection=${encodeURIComponent(connectionId)}`, { cache: "no-store" });
        if (!response.ok) return;
        const result = await response.json() as { phase?: string };
        if (stopped || !result.phase) return;
        setPhase(result.phase);
        if (result.phase === "verified") setOpen(true);
      } catch {
        // Keep the last confirmed phase if the status request fails.
      }
    }
    const timer = window.setInterval(() => void poll(), 4000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [connectionId]);

  const rank = RANK[phase] ?? 0;
  return (
    <div className="mt-6">
      <ol className="grid gap-3 sm:grid-cols-3" aria-label="Payment progress">
        {STEPS.map((step, index) => {
          const complete = rank >= index + 1;
          return (
            <li
              key={step.label}
              className={`rounded-xl bg-white px-3 py-3 text-sm font-semibold ${complete ? "border-b-4 border-emerald-600 text-emerald-800" : "border-b-4 border-slate-200 text-slate-500"}`}
            >
              {step.label}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        {phase === "failed"
          ? "The payment webhook reported that this payment did not succeed."
          : "Confirm the M-Pesa prompt on your phone. This page never asks for your PIN. A step gets a green underline only after the signed payment webhook confirms it."}
      </p>
      {open ? (
        <div role="dialog" aria-modal="true" aria-labelledby="mpesa-ready-title" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4">
          <div className="max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl">
            <p id="mpesa-ready-title" className="text-2xl font-semibold text-emerald-800">You&apos;re all set</p>
            <p className="mt-2 text-sm text-slate-600">Your Direct Connect payment is verified.</p>
            <a className="button-primary mt-5 inline-flex rounded-xl px-4 py-2 text-sm font-semibold" href="/seeker?payment=mpesa-confirmed">Continue</a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
