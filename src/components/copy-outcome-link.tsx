"use client";

import { useEffect, useRef, useState } from "react";

export function CopyOutcomeLink({ path }: { path: string }) {
  const [status, setStatus] = useState("");
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timeout.current) clearTimeout(timeout.current);
  }, []);

  async function copy() {
    const url = new URL(path, window.location.origin).toString();
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard is unavailable.");
      await navigator.clipboard.writeText(url);
      setStatus("Link copied.");
    } catch {
      setStatus("The link could not be copied. Copy it from the address bar after opening the card.");
    }
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = setTimeout(() => setStatus(""), 2500);
  }

  return (
    <button type="button" className="outcome-share" onClick={copy}>
      <span className="sr-only">Copy link to this verified outcome. </span>
      <span aria-live="polite">{status || "Copy link"}</span>
    </button>
  );
}
