"use client";

import { useState, type FormEvent } from "react";
import {
  formatPrice,
  type BlackNovemberPromo,
} from "@/lib/promo-settings";
import { SOCIAL_PLATFORMS, type SocialLinks } from "@/lib/social-settings";
import { BrandSocialIcon } from "@/components/brand-social-icon";

function toLocalDateTime(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function AdminSiteSettings({
  initialPromo,
  initialSocialLinks,
}: {
  initialPromo: BlackNovemberPromo;
  initialSocialLinks: SocialLinks;
}) {
  const [promo, setPromo] = useState(initialPromo);
  const [originalPrice, setOriginalPrice] = useState(formatPrice(initialPromo.originalPriceMinor));
  const [discountedPrice, setDiscountedPrice] = useState(formatPrice(initialPromo.discountedPriceMinor));
  const [expiresAt, setExpiresAt] = useState(toLocalDateTime(initialPromo.expiresAt));
  const [socialLinks, setSocialLinks] = useState(initialSocialLinks);
  const [promoError, setPromoError] = useState("");
  const [socialError, setSocialError] = useState("");
  const [promoMessage, setPromoMessage] = useState("");
  const [socialMessage, setSocialMessage] = useState("");
  const [promoBusy, setPromoBusy] = useState(false);
  const [socialBusy, setSocialBusy] = useState(false);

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

  async function saveSocial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSocialBusy(true);
    setSocialError("");
    setSocialMessage("");
    try {
      const response = await fetch("/api/admin/site-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ socialLinks }),
        cache: "no-store",
      });
      const result = await response.json() as { socialLinks?: SocialLinks; error?: string };
      if (!response.ok || !result.socialLinks) throw new Error(result.error || "Could not save social links.");
      setSocialLinks(result.socialLinks);
      setSocialMessage("Social links saved and published in the site footer.");
    } catch (error) {
      setSocialError(error instanceof Error ? error.message : "Could not save social links.");
    } finally {
      setSocialBusy(false);
    }
  }

  return (
    <section id="platform-site-settings" className="grid gap-5 xl:grid-cols-2" aria-label="Public site settings">
      <div className="surface-card rounded-2xl p-5">
        <h2 className="font-semibold">Black November promotion</h2>
        <p className="mt-1 text-sm text-slate-500">
          Edit the home-page card and countdown. The introductory $19.99 cap applies to USD checkout only; the final quote is shown before payment.
        </p>
        <form className="mt-5 grid gap-4" onSubmit={savePromo}>
          <label className="flex items-center gap-3 text-sm font-medium">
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
        {promoMessage ? <p className="mt-3 text-sm text-emerald-700" role="status">{promoMessage}</p> : null}
        {promoError ? <p className="mt-3 text-sm text-rose-700" role="alert">{promoError}</p> : null}
      </div>

      <div className="surface-card rounded-2xl p-5">
        <h2 className="font-semibold">Raccoon social media</h2>
        <p className="mt-1 text-sm text-slate-500">Enter a public profile URL or handle. Links are checked against each platform before appearing in the footer.</p>
        <form className="mt-5 grid gap-4" onSubmit={saveSocial}>
          {SOCIAL_PLATFORMS.map((platform) => (
            <label key={platform.id} className="text-sm">
              <span className="flex items-center gap-2 text-slate-500"><BrandSocialIcon platform={platform.id} className="h-4 w-4" />{platform.label}</span>
              <input
                type="text"
                maxLength={2048}
                value={socialLinks[platform.id]}
                onChange={(event) => setSocialLinks({ ...socialLinks, [platform.id]: event.target.value })}
                placeholder={platform.id === "whatsapp" ? "+15551234567 or https://wa.me/…" : "@raccoon or https://…"}
                className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
              />
            </label>
          ))}
          <button type="submit" disabled={socialBusy} className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
            {socialBusy ? "Saving…" : "Save social links"}
          </button>
        </form>
        {socialMessage ? <p className="mt-3 text-sm text-emerald-700" role="status">{socialMessage}</p> : null}
        {socialError ? <p className="mt-3 text-sm text-rose-700" role="alert">{socialError}</p> : null}
      </div>
    </section>
  );
}
