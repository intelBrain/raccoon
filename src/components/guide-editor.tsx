"use client";

import { useState, type FormEvent } from "react";
import {
  GUIDE_ANSWER_MAX,
  GUIDE_PAIR_LIMIT,
  GUIDE_QUESTION_MAX,
  inspectGuidePairs,
  type GuidePair,
} from "@/lib/guide-match";

export function GuideEditor({ initial }: { initial: GuidePair[] }) {
  const [pairs, setPairs] = useState<GuidePair[]>(initial);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function update(index: number, field: keyof GuidePair, value: string) {
    setPairs((current) => current.map((pair, pairIndex) => pairIndex === index ? { ...pair, [field]: value } : pair));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const prepared = pairs
      .map((pair) => ({
        question: pair.question.replace(/\s+/g, " ").trim(),
        answer: pair.answer.replace(/\s+/g, " ").trim(),
      }))
      .filter((pair) => pair.question || pair.answer);
    const inspected = inspectGuidePairs(prepared);
    if ("error" in inspected) {
      setError(inspected.error);
      setBusy(false);
      return;
    }
    try {
      const response = await fetch("/api/admin/guide-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pairs: inspected.pairs }),
      });
      const result = await response.json() as { pairs?: GuidePair[]; error?: string };
      if (!response.ok || !result.pairs) throw new Error(result.error || "Could not save the Raccoon guide.");
      setPairs(result.pairs);
      setMessage(result.pairs.length ? "Raccoon guide saved. Aria uses these answers first." : "Custom guide questions removed. Aria is using the built-in answers.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the Raccoon guide.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-4" onSubmit={(event) => void save(event)}>
      {pairs.length === 0 ? (
        <p className="text-sm text-slate-500">No custom questions yet. Aria uses the built-in answers until you add one.</p>
      ) : (
        <ol className="grid gap-3">
          {pairs.map((pair, index) => (
            <li key={index} className="admin-pair grid gap-2 p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Question {index + 1}</span>
                <button
                  type="button"
                  className="text-sm font-semibold text-rose-700"
                  onClick={() => setPairs((current) => current.filter((_, pairIndex) => pairIndex !== index))}
                >
                  Remove
                </button>
              </div>
              <label className="text-sm">
                <span className="sr-only">Question {index + 1}</span>
                <input
                  value={pair.question}
                  maxLength={GUIDE_QUESTION_MAX}
                  onChange={(event) => update(index, "question", event.target.value)}
                  placeholder="Question visitors ask"
                  className="theme-input w-full rounded-xl border px-3 py-2"
                />
              </label>
              <label className="text-sm">
                <span className="sr-only">Answer {index + 1}</span>
                <textarea
                  value={pair.answer}
                  maxLength={GUIDE_ANSWER_MAX}
                  rows={3}
                  onChange={(event) => update(index, "answer", event.target.value)}
                  placeholder="Short plain-text answer, about two sentences"
                  className="theme-input w-full rounded-xl border px-3 py-2"
                />
              </label>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="admin-action-button disabled:opacity-50"
          disabled={pairs.length >= GUIDE_PAIR_LIMIT}
          onClick={() => setPairs((current) => [...current, { question: "", answer: "" }])}
        >
          Add question
        </button>
        <button type="submit" disabled={busy} className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
          {busy ? "Saving…" : "Save Raccoon guide"}
        </button>
      </div>
      {message ? <p className="text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="text-sm text-rose-700" role="alert">{error}</p> : null}
    </form>
  );
}
