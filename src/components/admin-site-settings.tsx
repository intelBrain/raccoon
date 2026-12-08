"use client";

import { useState, type FormEvent } from "react";
import {
  formatPrice,
  type BlackNovemberPromo,
} from "@/lib/promo-settings";
import { type SocialLinks } from "@/lib/social-settings";
import { SocialLinksEditor } from "@/components/social-links-editor";
import { HomepageHeaderEditor } from "@/components/homepage-header-editor";
import { HeroPhotoManager } from "@/components/hero-photo-manager";
import type { HomepageStatOverrides } from "@/lib/homepage-stats";
import { DEFAULT_HOMEPAGE_COPY, DEFAULT_HOMEPAGE_HEADER, type HomepageCopy, type HomepageHeaderOverride } from "@/lib/homepage-header";
import type { HeroSlide, HiddenHeroPhoto } from "@/lib/hero-photos";

function toLocalDateTime(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function AdminSiteSettings({
  initialPromo,
  initialSocialLinks,
  homepageStats,
  liveHomepageStats,
  homepageHeader,
  homepageCopy,
  heroSlides,
  hiddenHeroPhotos,
}: {
  initialPromo: BlackNovemberPromo;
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
        Every public homepage line: the two promises, the heading, button labels, section titles, and short supporting lines. Plain text only. Leave a line blank to show the current default, including {DEFAULT_HOMEPAGE_COPY.promisePrimary}, {DEFAULT_HOMEPAGE_COPY.promiseSecondary}, and {DEFAULT_HOMEPAGE_HEADER}. Font style, size, alignment, and colour apply to the hero texts. Photo motion and text motion stay Playing or Still. Department admins cannot save this.
      </p>
      <div className="admin-stack">
        <HomepageHeaderEditor initial={homepageHeader} initialCopy={homepageCopy} />
      </div>
    </section>
    <section className="admin-panel" aria-label="Homepage photos">
      <h2>Homepage photos</h2>
      <p className="admin-note">
        These photos play one at a time on the public homepage. Add a JPEG, PNG, or WebP up to 4 MB and it joins the set. Remove a photo and it leaves the set. Built-in photos stay in the set until you remove them. Human Resources can manage this set as well.
      </p>
      <HeroPhotoManager initialSlides={heroSlides} initialHidden={hiddenHeroPhotos} />
    </section>
    <section className="admin-panel" aria-label="Homepage feedback">
      <h2>Homepage feedback</h2>
      <p className="admin-note">The public count row is now feedback posts. Write them in Homepage feedback, above. Human Resources can edit the same posts.</p>
    </section>
    <section className="admin-panel" aria-label="Black November promotion">
      <h2>Black November promotion</h2>
      <p className="admin-note">
        Edit the home-page card and countdown. The introductory $19.99 cap applies to USD checkout only; the final quote is shown before payment.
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
    <section className="admin-panel" aria-label="Raccoon social media">
      <h2>Raccoon social media</h2>
      <p className="admin-note">Add a public profile URL or handle, or remove one. A removed handle disappears from the footer. Links are checked against each platform before they appear.</p>
      <div className="admin-stack">
        <SocialLinksEditor initialLinks={initialSocialLinks} />
      </div>
    </section>
    </>
  );
}
