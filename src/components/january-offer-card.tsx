import Link from "next/link";
import type { BlackNovemberPromo } from "@/lib/promo-settings";
import { formatPrice } from "@/lib/promo-settings";

export function JanuaryOfferCard({ promo }: { promo: BlackNovemberPromo }) {
  const ends = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(promo.expiresAt));
  return (
    <aside className="january-offer" aria-label={promo.title}>
      <div>
        <p className="january-offer-year">01</p>
        <p className="january-offer-kicker">New year</p>
      </div>
      <div>
        <h2>{promo.title}</h2>
        <p>{promo.message}</p>
        <p className="january-offer-price">
          <span>Until {ends}</span>
          <s>${formatPrice(promo.originalPriceMinor)}</s>
          <strong>${formatPrice(promo.discountedPriceMinor)}</strong>
        </p>
        <Link href="/projects">Browse projects</Link>
      </div>
    </aside>
  );
}
