"use client";

import { useState, type FormEvent } from "react";
import { Card } from "@/components/ui";
import { DEFAULT_DIRECT_CONNECT_FEE_MINOR } from "@/lib/direct-connect-fee-policy";

export function DirectConnectFeeSettings({ initialFeeMinor }: { initialFeeMinor: number }) {
  const [fee, setFee] = useState((initialFeeMinor / 100).toFixed(2));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/direct-connect-fee", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseFee: fee }),
        cache: "no-store",
      });
      const result = await response.json() as { baseFeeMinor?: number; error?: string };
      if (!response.ok || typeof result.baseFeeMinor !== "number") {
        throw new Error(result.error || "Could not save the Direct Connect fee.");
      }
      setFee((result.baseFeeMinor / 100).toFixed(2));
      setMessage("Direct Connect base fee updated. New quotes use this fee; existing payments are unchanged.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the Direct Connect fee.");
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setFee((DEFAULT_DIRECT_CONNECT_FEE_MINOR / 100).toFixed(2));
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/direct-connect-fee", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseFee: (DEFAULT_DIRECT_CONNECT_FEE_MINOR / 100).toFixed(2) }),
        cache: "no-store",
      });
      const result = await response.json() as { baseFeeMinor?: number; error?: string };
      if (!response.ok || typeof result.baseFeeMinor !== "number") {
        throw new Error(result.error || "Could not reset the Direct Connect fee.");
      }
      setFee((result.baseFeeMinor / 100).toFixed(2));
      setMessage("Direct Connect base fee reset to $30.00.");
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "Could not reset the Direct Connect fee.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="font-semibold">Direct Connect fee</h2>
      <p className="mt-1 text-sm text-slate-500">
        Talent pays this base fee to complete a job or project application. After the work is finished and they are paid, they pay 5% of that amount. Existing payment records are never changed.
      </p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={save}>
        <label className="text-sm">
          <span className="block text-slate-500">Base fee (USD)</span>
          <input
            required
            type="number"
            min="5"
            max="10000"
            step="0.01"
            value={fee}
            onChange={(event) => setFee(event.target.value)}
            className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
          />
        </label>
        <button type="submit" disabled={busy} className="button-primary min-h-10 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
          {busy ? "Saving…" : "Save fee"}
        </button>
        <button type="button" disabled={busy} onClick={() => void reset()} className="admin-action-button disabled:opacity-60">
          Reset to $30.00
        </button>
      </form>
      {message ? <p className="mt-3 text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="mt-3 text-sm text-rose-700" role="alert">{error}</p> : null}
    </Card>
  );
}
