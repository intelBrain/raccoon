"use client";

import type { BlackNovemberPromo } from "@/lib/promo-settings";
import { PromoFloatingCard } from "@/components/promo-floating-card";

function ChristmasTree() {
  return (
    <svg className="christmas-tree" viewBox="0 0 72 96" width="72" height="96" aria-hidden="true">
      <polygon points="36,4 58,34 48,34 66,58 52,58 70,86 6,86 24,58 10,58 28,34 18,34" fill="#1f7a45" />
      <polygon points="36,4 58,34 48,34 36,22" fill="#2f9a5a" />
      <rect x="30" y="86" width="12" height="8" rx="1" fill="#6b3a1f" />
      <circle cx="36" cy="28" r="3.2" fill="#ffe08a" />
      <circle cx="26" cy="46" r="3.2" fill="#e23b3b" />
      <circle cx="46" cy="50" r="3" fill="#7ee0ff" />
      <circle cx="34" cy="68" r="3.2" fill="#f4f7fb" />
      <circle cx="48" cy="70" r="2.6" fill="#ffe08a" />
      <polygon points="36,0 38.2,6 33.8,6" fill="#ffe08a" />
    </svg>
  );
}

function Santa() {
  return (
    <svg className="christmas-santa" viewBox="0 0 78 96" width="72" height="88" aria-hidden="true">
      <path d="M16 40c4-28 46-30 50 0" fill="#d7263d" />
      <circle cx="64" cy="14" r="7" fill="#fff" />
      <rect x="12" y="36" width="52" height="10" rx="5" fill="#fff" />
      <circle cx="38" cy="56" r="16" fill="#f3c7a5" />
      <circle cx="32" cy="54" r="1.8" fill="#3b2416" />
      <circle cx="44" cy="54" r="1.8" fill="#3b2416" />
      <path d="M30 60c2 3 6 4 8 4s6-1 8-4" fill="none" stroke="#c9846a" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M20 58c2 22 34 22 36 0-6 8-12 10-18 10s-12-2-18-10z" fill="#fff" />
    </svg>
  );
}

export function ChristmasOfferCard({ promo, stack = 0, rememberPosition = true }: { promo: BlackNovemberPromo; stack?: number; rememberPosition?: boolean }) {
  return (
    <PromoFloatingCard
      promo={promo}
      stack={stack}
      rememberPosition={rememberPosition}
      storageKey="jobline.promo-card.christmas"
      titleId="christmas-offer-title"
      kicker="December celebration"
      href="/jobs"
      cta="See December roles"
      tone="christmas"
    >
      <div className="christmas-offer-snow" aria-hidden="true">
        <span /><span /><span /><span /><span /><span /><span /><span /><span /><span />
      </div>
      <div className="christmas-lights" aria-hidden="true">
        <i /><i /><i /><i /><i /><i /><i />
      </div>
      <div className="christmas-offer-art" aria-hidden="true">
        <ChristmasTree />
        <Santa />
      </div>
    </PromoFloatingCard>
  );
}
