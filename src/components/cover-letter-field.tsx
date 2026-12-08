"use client";

import { useState } from "react";

type SavedLetter = {
  id: string;
  name: string;
  body: string;
};

export function CoverLetterField({ templates }: { templates: SavedLetter[] }) {
  const [body, setBody] = useState("");
  return (
    <div className="space-y-3">
      {templates.length ? (
        <label className="block text-sm">
          <span className="text-slate-500">Saved letter</span>
          <select
            className="theme-input mt-1 min-h-11 w-full rounded-xl border px-3 py-2 text-sm"
            defaultValue=""
            onChange={(event) => {
              const selected = templates.find((item) => item.id === event.target.value);
              if (selected) setBody(selected.body);
              event.target.value = "";
            }}
          >
            <option value="">Choose a saved letter</option>
            {templates.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-xs text-slate-500">Save a letter in your workspace, then choose it here next time.</p>
      )}
      <label className="block text-sm">
        <span className="text-[var(--secondary)]">Cover letter</span>
        <textarea
          name="coverLetter"
          maxLength={4000}
          rows={5}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Why you want this role"
          className="theme-input mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none"
        />
      </label>
    </div>
  );
}
