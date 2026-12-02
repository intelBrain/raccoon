"use client";

import { useState } from "react";
import type { DepartmentId } from "@/lib/department-types";

export function DepartmentAiInsight({ department }: { department: DepartmentId }) {
  const [insight, setInsight] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function generateInsight() {
    setBusy(true);
    setError("");
    setInsight("");
    try {
      const response = await fetch(`/api/admin/departments/${department}/insights`, {
        method: "POST",
        cache: "no-store",
      });
      const result = await response.json() as { insight?: string; error?: string };
      if (!response.ok || !result.insight) throw new Error(result.error || "AI insight generation failed.");
      setInsight(result.insight);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "AI insight generation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-card rounded-2xl border border-violet-200 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-semibold">AI department insights</h2><p className="mt-1 text-sm text-slate-500">Only aggregated counts and trends are sent to the configured AI provider. No names, emails, documents, or free-text records are included.</p></div>
        <button type="button" className="admin-action-button" onClick={generateInsight} disabled={busy}>{busy ? "Analyzing…" : "Generate insight"}</button>
      </div>
      {insight ? <p className="mt-4 whitespace-pre-wrap rounded-xl bg-violet-50 p-4 text-sm text-violet-950" role="status">{insight}</p> : null}
      {error ? <p className="mt-4 text-sm text-rose-600" role="alert">{error}</p> : null}
      {!insight && !error ? <p className="mt-3 text-xs text-slate-500">Requires OPENAI_API_KEY on the server. AI output is advisory and should be verified before action.</p> : null}
    </section>
  );
}
