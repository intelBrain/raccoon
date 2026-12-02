"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { BlackNovemberPromo } from "@/lib/promo-settings";
import { formatPrice } from "@/lib/promo-settings";

export function BlackNovemberCard({ promo }: { promo: BlackNovemberPromo }) {
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const expiresAt = new Date(promo.expiresAt).getTime();
    const update = () => setRemainingMs(Math.max(0, expiresAt - Date.now()));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [promo.expiresAt]);

  const expired = remainingMs !== null && remainingMs <= 0;
  const remainingSeconds = remainingMs === null ? 0 : Math.floor(remainingMs / 1000);
  const days = Math.floor(remainingSeconds / 86_400);
  const hours = Math.floor((remainingSeconds % 86_400) / 3_600);
  const minutes = Math.floor((remainingSeconds % 3_600) / 60);
  const seconds = remainingSeconds % 60;

  if (dismissed) return null;

  return (
    <aside className="black-november-card black-november-floating" aria-labelledby="black-november-title">
      <div aria-hidden="true" className="black-november-glow black-november-glow-one" />
      <div aria-hidden="true" className="black-november-glow black-november-glow-two" />
      <div className="black-november-content">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="black-november-kicker">Limited-time connection offer</p>
            <h2 id="black-november-title" className="black-november-title">{promo.title}</h2>
          </div>
          <button
            type="button"
            className="black-november-dismiss"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss promotional offer"
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <p className="black-november-message">{promo.message}</p>
        <div className="black-november-offer-row">
          <div className="min-w-0">
            {expired ? (
              <p className="font-semibold text-amber-100">Offer ended</p>
            ) : (
              <>
                <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-white/65">Direct Connect · USD</p>
                <p className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-xs text-white/55 line-through">${formatPrice(promo.originalPriceMinor)}</span>
                  <strong className="text-2xl font-bold tracking-tight text-amber-100">${formatPrice(promo.discountedPriceMinor)}</strong>
                </p>
              </>
            )}
          </div>
          <div className="shrink-0">
            <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-white/65">Time left</p>
            <div className="mt-1.5 flex gap-1" role="timer" aria-label={expired ? "Offer expired" : "Time remaining on the promotional offer"}>
              {remainingMs === null ? (
                <span className="text-xs text-white/75">Starting…</span>
              ) : expired ? (
                <span className="font-semibold text-amber-100">Expired</span>
              ) : (
                <>
                  <CountdownUnit value={days} label="d" />
                  <CountdownUnit value={hours} label="h" />
                  <CountdownUnit value={minutes} label="m" />
                  <CountdownUnit value={seconds} label="s" />
                </>
              )}
            </div>
          </div>
        </div>
        {!expired ? (
          <Link href="/jobs" className="black-november-button mt-3 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition hover:-translate-y-0.5">
            Explore jobs <span aria-hidden="true">→</span>
          </Link>
        ) : null}
        <p className="black-november-disclaimer">
          Eligible USD checkouts only. Final job-specific fee is confirmed before payment.
        </p>
      </div>
    </aside>
  );
}

function CountdownUnit({ value, label }: { value: number; label: string }) {
  return (
    <span className="black-november-countdown-unit">
      <strong>{String(value).padStart(2, "0")}</strong>
      <span>{label}</span>
    </span>
  );
}
