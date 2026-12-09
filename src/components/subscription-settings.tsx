"use client";

import { useState, type FormEvent } from "react";
import { Card } from "@/components/ui";
import { formatPrice } from "@/lib/promo-settings";
import type { SubscriptionProgram } from "@/lib/subscription-plans";

export function SubscriptionSettings({ initial }: { initial: SubscriptionProgram }) {
  const [program, setProgram] = useState(initial);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const form = new FormData(event.currentTarget);
    const plans = program.plans.map((plan) => ({
      id: plan.id,
      price: String(form.get(`price_${plan.id}`) || ""),
      applicationLimit: String(form.get(`limit_${plan.id}`) || ""),
      enabled: form.get(`enabled_${plan.id}`) === "on",
    }));
    try {
      const response = await fetch("/api/admin/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: form.get("program") === "on", plans }),
        cache: "no-store",
      });
      const result = await response.json() as { program?: SubscriptionProgram; error?: string; directConnectMandatory?: boolean };
      if (!response.ok || !result.program) throw new Error(result.error || "Could not save the subscription.");
      setProgram(result.program);
      setMessage(result.program.enabled ? "Subscriptions are on." : "Subscriptions are off.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the subscription.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="subscription">
      <h2 className="font-semibold">Subscriptions</h2>
      <p className="mt-1 text-sm text-slate-500">Turn them on or off, then set each price.</p>
      <form className="mt-4 grid gap-4" onSubmit={save}>
        <label className="access-switch">
          <input type="checkbox" role="switch" name="program" defaultChecked={program.enabled} />
          <span>Subscriptions</span>
        </label>
        <div className="grid gap-3 md:grid-cols-2">
          {program.plans.map((plan) => (
            <fieldset key={plan.id} className="grid gap-2 rounded-xl border border-slate-200 p-3">
              <legend className="px-1 text-sm font-semibold">{plan.label}</legend>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name={`enabled_${plan.id}`} defaultChecked={plan.enabled} />
                Offer this period
              </label>
              <label className="text-sm">
                <span className="text-slate-500">Price (USD)</span>
                <input required name={`price_${plan.id}`} inputMode="decimal" defaultValue={formatPrice(plan.priceMinor)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
              </label>
              <label className="text-sm">
                <span className="text-slate-500">Project applications</span>
                <input required name={`limit_${plan.id}`} type="number" min={1} max={500} defaultValue={plan.applicationLimit} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
              </label>
            </fieldset>
          ))}
        </div>
        <button type="submit" disabled={busy} className="button-primary min-h-10 w-fit rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
          {busy ? "Saving…" : "Save subscription"}
        </button>
      </form>
      {message ? <p className="mt-3 text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="mt-3 text-sm text-rose-700" role="alert">{error}</p> : null}
    </Card>
  );
}
