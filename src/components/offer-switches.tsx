"use client";

import { useState } from "react";
import { Card } from "@/components/ui";
import type { OfferId } from "@/lib/promo-settings";

const LABELS: Record<OfferId, string> = {
  "black-november": "Black November",
  christmas: "Christmas offer",
  january: "January offer",
};

export function OfferSwitches({ initial }: { initial: Array<{ id: OfferId; title: string; enabled: boolean }> }) {
  const [offers, setOffers] = useState(initial);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<OfferId | null>(null);

  async function toggle(id: OfferId, enabled: boolean) {
    setBusy(id);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/offers/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offer: id, enabled }),
        cache: "no-store",
      });
      const result = await response.json() as { enabled?: boolean; error?: string };
      if (!response.ok || typeof result.enabled !== "boolean") throw new Error(result.error || "Could not update this offer.");
      setOffers((current) => current.map((offer) => offer.id === id ? { ...offer, enabled: result.enabled === true } : offer));
      setMessage(`${LABELS[id]} is ${result.enabled ? "on" : "off"}.`);
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Could not update this offer.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card id="offers">
      <h2 className="font-semibold">Offer cards</h2>
      <p className="mt-1 text-sm text-slate-500">Turn the homepage offer cards on or off. The platform admin edits the words, prices, and end dates.</p>
      <ul className="mt-4 grid gap-3">
        {offers.map((offer) => (
          <li key={offer.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2">
            <span>
              <strong className="block text-sm">{LABELS[offer.id]}</strong>
              <span className="text-xs text-slate-500">{offer.title}</span>
            </span>
            <button type="button" disabled={busy === offer.id} className="admin-action-button disabled:opacity-60" onClick={() => void toggle(offer.id, !offer.enabled)}>
              {offer.enabled ? "Turn off" : "Turn on"}
            </button>
          </li>
        ))}
      </ul>
      {message ? <p className="mt-3 text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="mt-3 text-sm text-rose-700" role="alert">{error}</p> : null}
    </Card>
  );
}
