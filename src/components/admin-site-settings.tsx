"use client";

import { useState, type FormEvent } from "react";
import {
  formatPrice,
  type BlackNovemberPromo,
} from "@/lib/promo-settings";
import { type SocialLinks } from "@/lib/social-settings";
import { SocialLinksEditor } from "@/components/social-links-editor";
import { HomepageHeaderEditor } from "@/components/homepage-header-editor";
import { OfferEditor } from "@/components/offer-editor";
import { HeroPhotoManager } from "@/components/hero-photo-manager";
import type { HomepageStatOverrides } from "@/lib/homepage-stats";
import { type HomepageCopy, type HomepageHeaderOverride } from "@/lib/homepage-header";
import type { HeroSlide, HiddenHeroPhoto } from "@/lib/hero-photos";

function toLocalDateTime(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function AdminSiteSettings({
  initialPromo,
  christmas,
  january,
  initialSocialLinks,
  homepageStats,
  liveHomepageStats,
  homepageHeader,
  homepageCopy,
  heroSlides,
  hiddenHeroPhotos,
}: {
  initialPromo: BlackNovemberPromo;
  christmas: BlackNovemberPromo;
  january: BlackNovemberPromo;
  initialSocialLinks: SocialLinks;
  homepageStats: HomepageStatOverrides;
  liveHomepageStats: HomepageStatOverrides;
  homepageHeader: HomepageHeaderOverride;
  homepageCopy: HomepageCopy;
  heroSlides: HeroSlide[];
  hiddenHeroPhotos: HiddenHeroPhoto[];
}) {
  const [promo, setPromo] = useState(initialPromo);
  const [originalPrice, setOriginalPrice] = useState(formatPrice(initialPromo.originalPriceMinor));
  const [discountedPrice, setDiscountedPrice] = useState(formatPrice(initialPromo.discountedPriceMinor));
  const [expiresAt, setExpiresAt] = useState(toLocalDateTime(initialPromo.expiresAt));
  const [promoError, setPromoError] = useState("");
  const [promoMessage, setPromoMessage] = useState("");
  const [promoBusy, setPromoBusy] = useState(false);

  async function savePromo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPromoBusy(true);
    setPromoError("");
    setPromoMessage("");
    try {
      const expiry = new Date(expiresAt);
      if (!Number.isFinite(expiry.getTime())) throw new Error("Choose a valid offer expiration.");
      const response = await fetch("/api/admin/site-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promo: {
            enabled: promo.enabled,
            title: promo.title,
            message: promo.message,
            originalPrice,
            discountedPrice,
            expiresAt: expiry.toISOString(),
          },
        }),
        cache: "no-store",
      });
      const result = await response.json() as { promo?: BlackNovemberPromo; error?: string };
      if (!response.ok || !result.promo) throw new Error(result.error || "Could not save the promotion.");
      setPromo(result.promo);
      setOriginalPrice(formatPrice(result.promo.originalPriceMinor));
      setDiscountedPrice(formatPrice(result.promo.discountedPriceMinor));
      setExpiresAt(toLocalDateTime(result.promo.expiresAt));
      setPromoMessage("Promotion saved. The countdown and eligible USD checkout pricing are updated.");
    } catch (error) {
      setPromoError(error instanceof Error ? error.message : "Could not save the promotion.");
    } finally {
      setPromoBusy(false);
    }
  }

  return (
    <>
    <section id="platform-site-settings" className="admin-panel" aria-label="Homepage text">
      <h2>Homepage text</h2>
      <p className="admin-note">
        Homepage lines. A blank line keeps the default.
      </p>
      <div className="admin-stack">
        <HomepageHeaderEditor initial={homepageHeader} initialCopy={homepageCopy} />
      </div>
    </section>
    <section className="admin-panel" id="homepage-photos" aria-label="Homepage photos">
      <h2>Homepage photos</h2>
      <p className="admin-note">
        JPEG, PNG, or WebP, up to 4 MB. They play one at a time.
      </p>
      <HeroPhotoManager initialSlides={heroSlides} initialHidden={hiddenHeroPhotos} />
    </section>
    <section className="admin-panel" aria-label="Homepage feedback">
      <h2>Homepage feedback</h2>
      <p className="admin-note">Public feedback posts.</p>
    </section>
    <section className="admin-panel" id="promotion" aria-label="Black November promotion">
      <h2>Black November promotion</h2>
      <p className="admin-note">
        Homepage card and countdown. The price is confirmed before payment.
      </p>
      <form className="admin-stack" onSubmit={savePromo}>
          <label className="admin-check">
            <input type="checkbox" checked={promo.enabled} onChange={(event) => setPromo({ ...promo, enabled: event.target.checked })} />
            Show the promotion while it is active
          </label>
          <label className="text-sm">
            <span className="text-slate-500">Card title</span>
            <input required minLength={3} maxLength={80} value={promo.title} onChange={(event) => setPromo({ ...promo, title: event.target.value })} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
          </label>
          <label className="text-sm">
            <span className="text-slate-500">Card message</span>
            <textarea required minLength={10} maxLength={300} rows={3} value={promo.message} onChange={(event) => setPromo({ ...promo, message: event.target.value })} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              <span className="text-slate-500">Original USD price</span>
              <input required inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" value={originalPrice} onChange={(event) => setOriginalPrice(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="text-slate-500">Promotional USD price</span>
              <input required inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" value={discountedPrice} onChange={(event) => setDiscountedPrice(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
            </label>
          </div>
          <label className="text-sm">
            <span className="text-slate-500">Offer expiration (your local time)</span>
            <input required type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
          </label>
          <button type="submit" disabled={promoBusy} className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
            {promoBusy ? "Saving…" : "Save promotion"}
          </button>
        </form>
        {promoMessage ? <p className="admin-flash is-good" role="status">{promoMessage}</p> : null}
        {promoError ? <p className="admin-flash is-issue" role="alert">{promoError}</p> : null}
    </section>
    <OfferEditor
      offerId="christmas"
      heading="Christmas offer"
      note="Shows on the homepage while it is on and the date has not passed."
      initial={christmas}
    />
    <OfferEditor
      offerId="january"
      heading="January offer"
      note="Shows on the homepage while it is on and the date has not passed."
      initial={january}
    />
    <section className="admin-panel" id="social" aria-label="Raccoon social media">
      <h2>Raccoon social media</h2>
      <p className="admin-note">Public profile links in the footer.</p>
      <div className="admin-stack">
        <SocialLinksEditor initialLinks={initialSocialLinks} />
      </div>
    </section>
    </>
  );
}
