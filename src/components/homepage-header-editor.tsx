"use client";

import { useState, type FormEvent } from "react";
import {
  DEFAULT_HOMEPAGE_HEADER,
  HOMEPAGE_HEADER_ALIGNMENT_OPTIONS,
  HOMEPAGE_HEADER_MAX_LENGTH,
  HOMEPAGE_HEADER_SIZE_OPTIONS,
  HOMEPAGE_HEADER_STYLE_OPTIONS,
  type HomepageHeaderAlignment,
  type HomepageHeaderOverride,
  type HomepageHeaderSize,
  type HomepageHeaderStyle,
} from "@/lib/homepage-header";

function chosenAlignment(value: string | undefined): HomepageHeaderAlignment {
  if (value === "center" || value === "right") return value;
  return "left";
}

export function HomepageHeaderEditor({ initial }: { initial: HomepageHeaderOverride }) {
  const [text, setText] = useState(initial.text ?? "");
  const [style, setStyle] = useState<HomepageHeaderStyle>(initial.style);
  const [size, setSize] = useState<HomepageHeaderSize>(initial.size);
  const [alignment, setAlignment] = useState<HomepageHeaderAlignment>(chosenAlignment(initial.alignment));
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
        body: JSON.stringify({ homepageHeader: { text, style, size, alignment } }),
      });
      const result = await response.json() as { homepageHeader?: HomepageHeaderOverride; error?: string };
      if (!response.ok || !result.homepageHeader) throw new Error(result.error || "Could not save the homepage header.");
      setText(result.homepageHeader.text ?? "");
      setStyle(result.homepageHeader.style === "italic" ? "italic" : "regular");
      setSize(result.homepageHeader.size === "small" || result.homepageHeader.size === "large" || result.homepageHeader.size === "extra-large" ? result.homepageHeader.size : "medium");
      setAlignment(chosenAlignment(result.homepageHeader.alignment));
      setMessage("Homepage header saved. Leave the field blank to show the default sentence.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the homepage header.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-3" onSubmit={(event) => void save(event)}>
      <label className="text-sm">
        <span className="text-slate-500">Homepage header</span>
        <input
          value={text}
          maxLength={HOMEPAGE_HEADER_MAX_LENGTH}
          placeholder={DEFAULT_HOMEPAGE_HEADER}
          onChange={(event) => setText(event.target.value)}
          className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">
          <span className="text-slate-500">Font style</span>
          <select
            value={style}
            onChange={(event) => setStyle(event.target.value === "italic" ? "italic" : "regular")}
            className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
          >
            {HOMEPAGE_HEADER_STYLE_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Font size</span>
          <select
            value={size}
            onChange={(event) => {
              const next = event.target.value;
              setSize(next === "small" || next === "large" || next === "extra-large" ? next : "medium");
            }}
            className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
          >
            {HOMEPAGE_HEADER_SIZE_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Alignment</span>
          <select
            value={alignment}
            onChange={(event) => setAlignment(chosenAlignment(event.target.value))}
            className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
          >
            {HOMEPAGE_HEADER_ALIGNMENT_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      <button type="submit" disabled={busy} className="button-primary min-h-11 w-fit rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
        {busy ? "Saving…" : "Save homepage header"}
      </button>
      {message ? <p className="text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="text-sm text-rose-700" role="alert">{error}</p> : null}
    </form>
  );
}
