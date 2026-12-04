"use client";

import { useState, type FormEvent, type ReactNode } from "react";

type Kind = { value: string; label: string };

export function DocumentUploadForm({
  action,
  fieldName,
  accept,
  kinds,
  maxBytes,
  extensions,
  stored,
  children,
}: {
  action: string;
  fieldName: string;
  accept: string;
  kinds?: Kind[];
  maxBytes: number;
  extensions: string[];
  stored: boolean;
  children?: ReactNode;
}) {
  const [fileName, setFileName] = useState("");
  const [selected, setSelected] = useState(false);
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  function inspect(file: File | undefined) {
    if (!file) {
      setFileName("");
      setSelected(false);
      setChecked(false);
      setError("");
      return;
    }
    setFileName(file.name);
    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    const valid = extensions.includes(extension) && file.size > 0 && file.size <= maxBytes;
    setSelected(true);
    setChecked(valid);
    setError(valid ? "" : `Use ${extensions.join(", ")} up to ${Math.round(maxBytes / (1024 * 1024))} MB.`);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    if (!checked) {
      event.preventDefault();
      setError("Choose a valid file before uploading.");
      return;
    }
    setSending(true);
  }

  const steps = [
    { label: "File selected", done: selected },
    { label: "File checked", done: checked },
    { label: "Stored", done: stored },
  ];

  return (
    <form className="mt-4 space-y-3" action={action} method="post" encType="multipart/form-data" onSubmit={submit}>
      <ol className="grid gap-2 sm:grid-cols-3" aria-label="Upload progress">
        {steps.map((step) => (
          <li key={step.label} className={`rounded-xl px-3 py-2 text-xs font-semibold ${step.done ? "border-b-4 border-emerald-600 text-emerald-800" : "border-b-4 border-slate-200 text-slate-500"}`}>
            {step.label}
          </li>
        ))}
      </ol>
      <div className={kinds ? "grid gap-3 sm:grid-cols-[1fr_2fr_auto]" : "grid gap-3"}>
        {kinds ? (
          <label className="text-sm">
            <span className="text-slate-500">Document type</span>
            <select name="kind" required className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
              {kinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
            </select>
          </label>
        ) : null}
        <label className="text-sm">
          <span className="text-slate-500">File</span>
          <input
            type="file"
            name={fieldName}
            required
            accept={accept}
            className="theme-input mt-1 block w-full rounded-xl border px-3 py-2 text-sm"
            onChange={(event) => inspect(event.currentTarget.files?.[0])}
          />
          {fileName ? <span className="mt-1 block text-xs text-slate-500">Selected: {fileName}</span> : null}
        </label>
        {children}
        <button type="submit" disabled={!checked || sending} className="button-primary self-end rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60">
          {sending ? "Uploading…" : "Upload"}
        </button>
      </div>
      {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}
    </form>
  );
}
