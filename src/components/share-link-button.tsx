"use client";

import { useEffect, useRef, useState } from "react";

export function ShareLinkButton() {
  const [status, setStatus] = useState("");
  const statusTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showStatus(message: string) {
    if (statusTimeout.current) clearTimeout(statusTimeout.current);
    setStatus(message);
    statusTimeout.current = setTimeout(() => setStatus(""), 2500);
  }

  useEffect(
    () => () => {
      if (statusTimeout.current) clearTimeout(statusTimeout.current);
    },
    [],
  );

  async function shareLink() {
    const url = window.location.origin;
    try {
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(url);
          showStatus("Link copied.");
          return;
        } catch {
          // Fall back when browser clipboard permission is unavailable.
        }
      }

      const input = document.createElement("textarea");
      input.value = url;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
      input.select();
      const copied = document.execCommand("copy");
      input.remove();
      if (!copied) throw new Error("Clipboard copy was rejected.");
      showStatus("Link copied.");
    } catch {
      showStatus("Could not share the link. Please copy it from your browser address bar.");
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={shareLink}
        aria-label="Copy Raccoon link"
        className="nav-menu-item"
      >
        <span>Copy link</span>
      </button>
      <span role="status" aria-live="polite" className="block px-3 text-xs text-neutral-300">{status}</span>
    </div>
  );
}
