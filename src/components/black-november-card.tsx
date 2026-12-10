"use client";

import type { BlackNovemberPromo } from "@/lib/promo-settings";
import { PROMO_POSITION_STORAGE_KEY } from "@/lib/promo-drag";
import { PromoFloatingCard } from "@/components/promo-floating-card";

export function BlackNovemberCard({ promo, stack = 0, rememberPosition = true }: { promo: BlackNovemberPromo; stack?: number; rememberPosition?: boolean }) {
  return (
    <PromoFloatingCard
      promo={promo}
      stack={stack}
      rememberPosition={rememberPosition}
      storageKey={PROMO_POSITION_STORAGE_KEY}
      titleId="black-november-title"
      kicker="Limited-time connection offer"
      href="/jobs"
      cta="Explore jobs"
    />
  );
}
