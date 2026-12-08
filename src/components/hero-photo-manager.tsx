"use client";

import { useState, type FormEvent } from "react";
import type { HeroSlide, HiddenHeroPhoto } from "@/lib/hero-photos";

type LibraryResponse = {
  slides?: HeroSlide[];
  hidden?: HiddenHeroPhoto[];
  error?: string;
};

export function HeroPhotoManager({
  initialSlides,
  initialHidden,
}: {
  initialSlides: HeroSlide[];
  initialHidden: HiddenHeroPhoto[];
}) {
  const [slides, setSlides] = useState(initialSlides);
  const [hidden, setHidden] = useState(initialHidden);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function apply(result: LibraryResponse) {
    if (result.slides) setSlides(result.slides);
    if (result.hidden) setHidden(result.hidden);
  }

  async function post(body: FormData | Record<string, string>) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/hero-photos", body instanceof FormData
        ? { method: "POST", body }
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json() as LibraryResponse;
      if (!response.ok || !result.slides) throw new Error(result.error || "The photo set could not be updated.");
      apply(result);
      return true;
    } catch (postError) {
      setError(postError instanceof Error ? postError.message : "The photo set could not be updated.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const saved = await post(data);
    if (saved) {
      form.reset();
      setMessage("Photo added. It now plays with the homepage set.");
    }
  }

  return (
    <div className="grid gap-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => void upload(event)}>
        <label className="text-sm">
          <span className="text-slate-500">JPEG, PNG, or WebP, up to 4 MB</span>
          <input
            name="photo"
            type="file"
            required
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            className="theme-input mt-1 block w-full text-sm"
          />
        </label>
        <button type="submit" disabled={busy} className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
          {busy ? "Saving…" : "Add photo"}
        </button>
      </form>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {slides.map((slide) => (
          <li key={slide.id} className="grid gap-2 rounded-xl border border-slate-200 p-2 dark:border-white/10">
            <img src={slide.src} alt="" className="h-24 w-full rounded-lg object-cover" />
            <span className="text-xs text-slate-500">{slide.label}</span>
            <button
              type="button"
              disabled={busy || slides.length <= 1}
              onClick={() => void post({ action: "remove", id: slide.id }).then((saved) => {
                if (saved) setMessage("Photo removed from the homepage set.");
              })}
              className="min-h-10 rounded-lg border border-slate-300 px-2 text-xs font-semibold disabled:opacity-50"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {hidden.length ? (
        <div className="grid gap-2">
          <p className="text-sm font-semibold">Built-in photos not playing</p>
          <ul className="flex flex-wrap gap-2">
            {hidden.map((photo) => (
              <li key={photo.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void post({ action: "restore", id: photo.id }).then((saved) => {
                    if (saved) setMessage("Built-in photo is playing again.");
                  })}
                  className="min-h-10 rounded-full border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50"
                >
                  Show {photo.label} again
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {message ? <p className="text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="text-sm text-rose-700" role="alert">{error}</p> : null}
    </div>
  );
}
