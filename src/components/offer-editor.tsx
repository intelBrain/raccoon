"use client";

import { useState, type FormEvent } from "react";
import { formatPrice, type BlackNovemberPromo, type OfferId } from "@/lib/promo-settings";

function toLocalDateTime(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function OfferEditor({
  offerId,
  heading,
  note,
  initial,
}: {
  offerId: Exclude<OfferId, "black-november">;
  heading: string;
  note: string;
  initial: BlackNovemberPromo;
}) {
  const [promo, setPromo] = useState(initial);
  const [originalPrice, setOriginalPrice] = useState(formatPrice(initial.originalPriceMinor));
  const [discountedPrice, setDiscountedPrice] = useState(formatPrice(initial.discountedPriceMinor));
  const [expiresAt, setExpiresAt] = useState(toLocalDateTime(initial.expiresAt));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const expiry = new Date(expiresAt);
      if (!Number.isFinite(expiry.getTime())) throw new Error("Choose a valid offer expiration.");
      const response = await fetch("/api/admin/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offer: offerId,
          promo: {
            enabled: promo.enabled,
            title: promo.title,
            message: promo.message,
            originalPrice,
            discountedPrice,
            expiresAt: expiry.toISOString(),
          },
        }),
        cache: "no-store",
      });
      const result = await response.json() as { promo?: BlackNovemberPromo; error?: string };
      if (!response.ok || !result.promo) throw new Error(result.error || "Could not save this offer.");
      setPromo(result.promo);
      setOriginalPrice(formatPrice(result.promo.originalPriceMinor));
      setDiscountedPrice(formatPrice(result.promo.discountedPriceMinor));
      setExpiresAt(toLocalDateTime(result.promo.expiresAt));
      setMessage("Offer saved.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this offer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-panel" id={`${offerId}-offer`} aria-label={heading}>
      <h2>{heading}</h2>
      <p className="admin-note">{note}</p>
      <form className="admin-stack" onSubmit={save}>
        <label className="admin-check">
          <input type="checkbox" checked={promo.enabled} onChange={(event) => setPromo({ ...promo, enabled: event.target.checked })} />
          Show this offer while it is active
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Card title</span>
          <input required minLength={3} maxLength={80} value={promo.title} onChange={(event) => setPromo({ ...promo, title: event.target.value })} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Card message</span>
          <textarea required minLength={10} maxLength={300} rows={3} value={promo.message} onChange={(event) => setPromo({ ...promo, message: event.target.value })} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            <span className="text-slate-500">Original USD price</span>
            <input required inputMode="decimal" value={originalPrice} onChange={(event) => setOriginalPrice(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
          </label>
          <label className="text-sm">
            <span className="text-slate-500">Offer USD price</span>
            <input required inputMode="decimal" value={discountedPrice} onChange={(event) => setDiscountedPrice(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
          </label>
        </div>
        <label className="text-sm">
          <span className="text-slate-500">Offer expiration (your local time)</span>
          <input required type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <button type="submit" disabled={busy} className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
          {busy ? "Saving…" : "Save offer"}
        </button>
      </form>
      {message ? <p className="admin-flash is-good" role="status">{message}</p> : null}
      {error ? <p className="admin-flash is-issue" role="alert">{error}</p> : null}
    </section>
  );
}
