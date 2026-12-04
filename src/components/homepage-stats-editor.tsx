"use client";

import { useState, type FormEvent } from "react";
import type { HomepageStatOverrides } from "@/lib/homepage-stats";

export function HomepageStatsEditor({ initial, live }: { initial: HomepageStatOverrides; live: HomepageStatOverrides }) {
  const [stats, setStats] = useState(initial);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/site-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homepageStats: stats }),
      });
      const result = await response.json() as { homepageStats?: HomepageStatOverrides; error?: string };
      if (!response.ok || !result.homepageStats) throw new Error(result.error || "Could not save the homepage figures.");
      setStats(result.homepageStats);
      setMessage("Homepage figures saved. Leave a field blank to use the live database count.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the homepage figures.");
    } finally {
      setBusy(false);
    }
  }

  const fields = [
    ["openOpportunities", "Open opportunities", live.openOpportunities],
    ["jobSeekers", "Job seekers", live.jobSeekers],
    ["employers", "Employers", live.employers],
  ] as const;

  return (
    <form className="grid gap-3" onSubmit={(event) => void save(event)}>
      <div className="grid gap-3 sm:grid-cols-3">
        {fields.map(([key, label, liveValue]) => (
          <label key={key} className="text-sm">
            <span className="text-slate-500">{label}</span>
            <input
              inputMode="numeric"
              value={stats[key] ?? ""}
              placeholder={String(liveValue ?? 0)}
              onChange={(event) => {
                const raw = event.target.value.trim();
                setStats({ ...stats, [key]: raw === "" ? null : Number(raw) });
              }}
              className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
            />
          </label>
        ))}
      </div>
      <button type="submit" disabled={busy} className="button-primary min-h-11 w-fit rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
        {busy ? "Saving…" : "Save homepage figures"}
      </button>
      {message ? <p className="text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="text-sm text-rose-700" role="alert">{error}</p> : null}
    </form>
  );
}
