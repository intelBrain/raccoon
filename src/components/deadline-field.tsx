"use client";

import { useState } from "react";

export function DeadlineField({ required = false }: { required?: boolean }) {
  const [iso, setIso] = useState("");
  return (
    <label className="block text-sm">
      <span className="text-[var(--secondary)]">{required ? "Deadline" : "Deadline (optional)"}</span>
      <input
        type="datetime-local"
        required={required}
        className="theme-input mt-1 min-h-11 w-full rounded-xl border px-3 text-sm"
        onChange={(event) => {
          const value = event.target.value;
          if (!value) {
            setIso("");
            return;
          }
          const parsed = new Date(value);
          setIso(Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString());
        }}
      />
      <input type="hidden" name="deadlineAt" value={iso} />
      <span className="mt-1 block text-xs text-slate-500">Stored in UTC. Visitors see it in their own time zone.</span>
    </label>
  );
}
