"use client";

import { useState, type FormEvent } from "react";
import { BrandSocialIcon } from "@/components/brand-social-icon";
import { SOCIAL_PLATFORMS, type SocialLinks } from "@/lib/social-settings";

export function SocialLinksEditor({ initialLinks }: { initialLinks: SocialLinks }) {
  const [links, setLinks] = useState(initialLinks);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement> | null, next = links) {
    event?.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/site-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ socialLinks: next }),
        cache: "no-store",
      });
      const result = await response.json() as { socialLinks?: SocialLinks; error?: string };
      if (!response.ok || !result.socialLinks) throw new Error(result.error || "Could not save social links.");
      setLinks(result.socialLinks);
      setMessage("Social handles saved. Empty handles are removed from the footer.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save social links.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-4" onSubmit={(event) => void save(event)}>
      {SOCIAL_PLATFORMS.map((platform) => (
        <div key={platform.id} className="text-sm">
          <span className="flex items-center gap-2 text-slate-500"><BrandSocialIcon platform={platform.id} className="h-4 w-4" />{platform.label}</span>
          <div className="admin-inline-field">
            <input
              type="text"
              maxLength={2048}
              value={links[platform.id]}
              onChange={(event) => setLinks({ ...links, [platform.id]: event.target.value })}
              placeholder={platform.id === "whatsapp" ? "+254712345678 or https://wa.me/…" : "@raccoon or https://…"}
              className="theme-input min-w-0 flex-1 rounded-xl border px-3 py-2"
            />
            <button
              type="button"
              disabled={busy || !links[platform.id]}
              className="admin-quiet-button"
              onClick={() => {
                const next = { ...links, [platform.id]: "" };
                setLinks(next);
                void save(null, next);
              }}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      <button type="submit" disabled={busy} className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
        {busy ? "Saving…" : "Save social handles"}
      </button>
      {message ? <p className="text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="text-sm text-rose-700" role="alert">{error}</p> : null}
    </form>
  );
}
