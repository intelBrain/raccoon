"use client";

import type { BlackNovemberPromo } from "@/lib/promo-settings";
import { PromoFloatingCard } from "@/components/promo-floating-card";

export function JanuaryOfferCard({ promo, stack = 0, rememberPosition = true }: { promo: BlackNovemberPromo; stack?: number; rememberPosition?: boolean }) {
  return (
    <PromoFloatingCard
      promo={promo}
      stack={stack}
      rememberPosition={rememberPosition}
      storageKey="jobline.promo-card.january"
      titleId="january-offer-title"
      kicker="New year connection offer"
      href="/projects"
      cta="Browse projects"
      tone="january"
    >
      <div className="january-spark" aria-hidden="true">
        <span /><span /><span /><span /><span />
      </div>
    </PromoFloatingCard>
  );
}
