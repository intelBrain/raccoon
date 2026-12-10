import Link from "next/link";
import { PricingPlanAction, PricingStatus } from "@/components/pricing-account";
import { getDirectConnectOffer } from "@/lib/direct-connect-fee";
import { DEFAULT_DIRECT_CONNECT_FEE_MINOR } from "@/lib/direct-connect-fee-policy";
import { defaultSubscriptionProgram, type SubscriptionProgram } from "@/lib/subscription-plans";
import { getSubscriptionProgram } from "@/lib/subscription-store";

export const revalidate = 60;

function usd(minor: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(minor / 100);
}

export default async function PricingPage() {
  const [program, directConnect] = await Promise.all([getSubscriptionProgram(), getDirectConnectOffer()]).catch((error: unknown) => {
    console.error("Could not read pricing settings:", error);
    return [defaultSubscriptionProgram(), { enabled: true, baseFeeMinor: DEFAULT_DIRECT_CONNECT_FEE_MINOR }] as [SubscriptionProgram, { enabled: boolean; baseFeeMinor: number }];
  });
  const directConnectLabel = !directConnect.enabled ? "Off" : program.enabled ? usd(directConnect.baseFeeMinor) : `${usd(directConnect.baseFeeMinor)} required`;

  return (
    <div className="pricing-page">
      <header className="pricing-hero">
        <p className="pricing-kicker">Pricing</p>
        <h1>Pricing</h1>
      </header>
      <PricingStatus />
      <div className="pricing-board">
        {program.enabled ? program.plans.filter((plan) => plan.enabled).map((plan) => (
          <article key={plan.id} className={`pricing-offer${plan.id === "annual" ? " is-featured" : ""}`}>
            <p>{plan.label}</p>
            <strong>{usd(plan.priceMinor)}</strong>
            <span>{plan.applicationLimit.toLocaleString()} applications · {plan.months} {plan.months === 1 ? "month" : "months"}</span>
            <PricingPlanAction planId={plan.id} />
          </article>
        )) : (
          <article className="pricing-offer">
            <p>Subscription</p>
            <strong>Off</strong>
            <span>{directConnect.enabled ? "Direct Connect applies." : "Not required."}</span>
          </article>
        )}
        <article className="pricing-offer">
          <p>Direct Connect</p>
          <strong>{directConnectLabel}</strong>
          <span>{directConnect.enabled ? (program.enabled ? "Optional." : "Required to apply.") : (program.enabled ? "Subscriptions apply." : "Not required.")}</span>
          <Link href="/direct-connect-policy">Policy</Link>
        </article>
      </div>
      <section className="pricing-sheet" aria-label="Fee schedule">
        <table>
          <tbody>
            <tr>
              <td>Browse</td>
              <td>$0</td>
            </tr>
            {program.enabled ? program.plans.filter((plan) => plan.enabled).map((plan) => (
              <tr key={plan.id}>
                <td>{plan.label}</td>
                <td>{usd(plan.priceMinor)}</td>
              </tr>
            )) : null}
            <tr>
              <td>Direct Connect</td>
              <td>{directConnect.enabled ? usd(directConnect.baseFeeMinor) : "Off"}</td>
            </tr>
            <tr>
              <td>Success fee</td>
              <td>5%</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}
