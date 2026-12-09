"use client";

import { useEffect, useId, useRef, useState } from "react";

const DEFAULT_LINKS = [
  ["#commission", "Commission"],
  ["#currencies", "Payout currencies"],
  ["#templates", "Notification templates"],
  ["#subscription", "Subscription"],
  ["#direct-connect", "Direct Connect"],
  ["#pathways", "Students and teams"],
  ["#flags", "Feature flags"],
  ["#homepage-feedback", "Homepage feedback"],
  ["#raccoon-guide", "Raccoon guide"],
  ["#platform-site-settings", "Homepage text"],
  ["#homepage-photos", "Homepage photos"],
  ["#promotion", "Black November"],
  ["#christmas-offer", "Christmas offer"],
  ["#january-offer", "January offer"],
  ["#social", "Social profiles"],
] as const;

export function SettingsMenu({
  links = DEFAULT_LINKS,
  label = "Settings",
}: {
  links?: readonly (readonly [string, string])[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="settings-menu" ref={root}>
      <button
        type="button"
        className="settings-menu-button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path fill="currentColor" d="M6.2 1.4h3.6l.4 1.7a5 5 0 0 1 1.3.8l1.6-.7 1.8 3.1-1.3 1.2c.1.4.1.8 0 1.2l1.3 1.2-1.8 3.1-1.6-.7a5 5 0 0 1-1.3.8l-.4 1.7H6.2l-.4-1.7a5 5 0 0 1-1.3-.8l-1.6.7L1.1 9.9l1.3-1.2a4 4 0 0 1 0-1.2L1.1 6.3l1.8-3.1 1.6.7a5 5 0 0 1 1.3-.8l.4-1.7Zm1.8 4.1a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" />
        </svg>
        {label}
        <svg className="settings-menu-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path fill="none" stroke="currentColor" strokeWidth="1.6" d="M2 4.2 6 8l4-3.8" />
        </svg>
      </button>
      {open ? (
        <nav id={menuId} aria-label={label}>
          {links.map(([href, item]) => (
            <a key={href} href={href} onClick={() => setOpen(false)}>{item}</a>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
