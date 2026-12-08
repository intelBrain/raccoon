"use client";

import { useState } from "react";

export function CopyLinkControl({ path, label }: { path: string; label: string }) {
  const [status, setStatus] = useState("");

  async function copy() {
    const url = new URL(path, window.location.origin).toString();
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard is unavailable.");
      await navigator.clipboard.writeText(url);
      setStatus("Link copied.");
    } catch {
      setStatus("The link could not be copied. Copy it from the address bar.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={copy} className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold">{label}</button>
      {status ? <span role="status" className="text-xs text-slate-500">{status}</span> : null}
    </div>
  );
}

export function PortfolioShare({ id }: { id: string }) {
  const path = `/portfolio/${id}`;

  function downloadPdf() {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    window.location.href = `/api/portfolio/${encodeURIComponent(id)}/pdf?zone=${encodeURIComponent(zone)}`;
  }

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <CopyLinkControl path={path} label="Copy link" />
      <button type="button" onClick={() => window.print()} className="button-ghost min-h-11 rounded-full px-4 text-sm font-medium">
        Print
      </button>
      <button type="button" onClick={downloadPdf} className="button-ghost min-h-11 rounded-full px-4 text-sm font-medium">
        Download PDF
      </button>
    </div>
  );
}
