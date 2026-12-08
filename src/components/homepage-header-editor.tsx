"use client";

import { useState, type FormEvent } from "react";
import {
  DEFAULT_HOMEPAGE_COPY,
  DEFAULT_HOMEPAGE_HEADER,
  HOMEPAGE_COPY_FIELDS,
  HOMEPAGE_HEADER_ALIGNMENT_OPTIONS,
  HOMEPAGE_HEADER_COLOR_OPTIONS,
  HOMEPAGE_HEADER_MAX_LENGTH,
  HOMEPAGE_HEADER_MOTION_OPTIONS,
  HOMEPAGE_HEADER_SIZE_OPTIONS,
  HOMEPAGE_HEADER_STYLE_OPTIONS,
  type HomepageCopy,
  type HomepageCopyKey,
  type HomepageHeaderAlignment,
  type HomepageHeaderColor,
  type HomepageHeaderMotion,
  type HomepageHeaderOverride,
  type HomepageHeaderSize,
  type HomepageHeaderStyle,
} from "@/lib/homepage-header";

const COPY_GROUPS: Array<[string, HomepageCopyKey[]]> = [
  ["Hero", ["brandEyebrow", "promisePrimary", "promiseSecondary", "heroLead", "aside", "asideLink"]],
  ["Buttons", ["buttonBusiness", "buttonPostProject", "buttonBrowseProjects", "buttonJoinTalent", "businessButton", "talentButton", "rolesButton"]],
  ["Sections", ["verifiedEyebrow", "verifiedTitle", "resultsLink", "jobsEyebrow", "jobsTitle", "jobsLink", "businessEyebrow", "businessTitle", "businessBody", "talentEyebrow", "talentTitle", "talentBody", "rolesEyebrow", "rolesTitle", "rolesBody", "figureProjects", "figureProjectsDetail", "figureJobs", "figureJobsDetail", "figureTalent", "figureTalentDetail", "figureBusinesses", "figureBusinessesDetail"]],
];

const FIELD_BY_KEY = new Map(HOMEPAGE_COPY_FIELDS.map((field) => [field[0], field]));

function chosenAlignment(value: string | undefined): HomepageHeaderAlignment {
  if (value === "center" || value === "right") return value;
  return "left";
}

function chosenColor(value: string | undefined): HomepageHeaderColor {
  if (value === "white" || value === "sand" || value === "sky" || value === "mint") return value;
  return "ivory";
}

function chosenMotion(value: string | undefined): HomepageHeaderMotion {
  return value === "still" ? "still" : "playing";
}

function blankCopy(copy: HomepageCopy) {
  return Object.fromEntries(HOMEPAGE_COPY_FIELDS.map(([key]) => [key, copy[key] ?? ""])) as Record<HomepageCopyKey, string>;
}

export function HomepageHeaderEditor({
  initial,
  initialCopy,
}: {
  initial: HomepageHeaderOverride;
  initialCopy: HomepageCopy;
}) {
  const [text, setText] = useState(initial.text ?? "");
  const [style, setStyle] = useState<HomepageHeaderStyle>(initial.style);
  const [size, setSize] = useState<HomepageHeaderSize>(initial.size);
  const [alignment, setAlignment] = useState<HomepageHeaderAlignment>(chosenAlignment(initial.alignment));
  const [color, setColor] = useState<HomepageHeaderColor>(chosenColor(initial.color));
  const [photoMotion, setPhotoMotion] = useState<HomepageHeaderMotion>(chosenMotion(initial.photoMotion));
  const [textMotion, setTextMotion] = useState<HomepageHeaderMotion>(chosenMotion(initial.textMotion));
  const [copy, setCopy] = useState<Record<HomepageCopyKey, string>>(blankCopy(initialCopy));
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
        body: JSON.stringify({ homepageHeader: { text, style, size, alignment, color, photoMotion, textMotion, copy } }),
      });
      const result = await response.json() as { homepageHeader?: HomepageHeaderOverride; homepageCopy?: HomepageCopy; error?: string };
      if (!response.ok || !result.homepageHeader || !result.homepageCopy) throw new Error(result.error || "Could not save the homepage.");
      setText(result.homepageHeader.text ?? "");
      setStyle(result.homepageHeader.style === "italic" ? "italic" : "regular");
      setSize(result.homepageHeader.size === "small" || result.homepageHeader.size === "large" || result.homepageHeader.size === "extra-large" ? result.homepageHeader.size : "medium");
      setAlignment(chosenAlignment(result.homepageHeader.alignment));
      setColor(chosenColor(result.homepageHeader.color));
      setPhotoMotion(chosenMotion(result.homepageHeader.photoMotion));
      setTextMotion(chosenMotion(result.homepageHeader.textMotion));
      setCopy(blankCopy(result.homepageCopy));
      setMessage("Homepage text saved. Leave a line blank to show its default.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the homepage.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-5" onSubmit={(event) => void save(event)}>
      <label className="text-sm">
        <span className="text-slate-500">Heading</span>
        <input
          value={text}
          maxLength={HOMEPAGE_HEADER_MAX_LENGTH}
          placeholder={DEFAULT_HOMEPAGE_HEADER}
          onChange={(event) => setText(event.target.value)}
          className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
        <label className="text-sm">
          <span className="text-slate-500">Font colour</span>
          <select
            value={color}
            onChange={(event) => setColor(chosenColor(event.target.value))}
            className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
          >
            {HOMEPAGE_HEADER_COLOR_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Photo motion</span>
          <select
            value={photoMotion}
            onChange={(event) => setPhotoMotion(chosenMotion(event.target.value))}
            className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
          >
            {HOMEPAGE_HEADER_MOTION_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Text motion</span>
          <select
            value={textMotion}
            onChange={(event) => setTextMotion(chosenMotion(event.target.value))}
            className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
          >
            {HOMEPAGE_HEADER_MOTION_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      {COPY_GROUPS.map(([group, keys]) => (
        <fieldset key={group} className="grid gap-3">
          <legend className="text-sm font-semibold">{group}</legend>
          {keys.map((key) => {
            const field = FIELD_BY_KEY.get(key);
            if (!field) return null;
            const [, label, max, fallback] = field;
            const long = max > 80;
            return (
              <label key={key} className="text-sm">
                <span className="text-slate-500">{label}</span>
                {long ? (
                  <textarea
                    value={copy[key]}
                    maxLength={max}
                    rows={3}
                    placeholder={fallback}
                    onChange={(event) => setCopy({ ...copy, [key]: event.target.value })}
                    className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
                  />
                ) : (
                  <input
                    value={copy[key]}
                    maxLength={max}
                    placeholder={fallback}
                    onChange={(event) => setCopy({ ...copy, [key]: event.target.value })}
                    className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
                  />
                )}
              </label>
            );
          })}
        </fieldset>
      ))}
      <button type="submit" disabled={busy} className="button-primary min-h-11 w-fit rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
        {busy ? "Saving…" : "Save homepage text"}
      </button>
      <p className="text-xs text-slate-500">A blank line shows {DEFAULT_HOMEPAGE_COPY.promisePrimary}, {DEFAULT_HOMEPAGE_COPY.promiseSecondary}, or {DEFAULT_HOMEPAGE_HEADER}.</p>
      {message ? <p className="text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="text-sm text-rose-700" role="alert">{error}</p> : null}
    </form>
  );
}
