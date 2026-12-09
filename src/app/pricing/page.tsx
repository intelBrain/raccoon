import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { getDirectConnectOffer } from "@/lib/direct-connect-fee";
import { DEFAULT_DIRECT_CONNECT_FEE_MINOR } from "@/lib/direct-connect-fee-policy";
import { defaultSubscriptionProgram, type SubscriptionProgram } from "@/lib/subscription-plans";
import { completeSubscriptionReturn, getSubscriptionProgram, readSubscriptionAccess } from "@/lib/subscription-store";

export const dynamic = "force-dynamic";

function usd(minor: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(minor / 100);
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const reference = typeof query.reference === "string" ? query.reference : typeof query.trxref === "string" ? query.trxref : "";
  const user = await currentUser();
  if (user?.role === "seeker" && reference) {
    await completeSubscriptionReturn(reference, user.id).catch(() => null);
  }
  let program: SubscriptionProgram = defaultSubscriptionProgram();
  let directConnect = { enabled: true, baseFeeMinor: DEFAULT_DIRECT_CONNECT_FEE_MINOR };
  try {
    [program, directConnect] = await Promise.all([getSubscriptionProgram(), getDirectConnectOffer()]);
  } catch (error) {
    console.error("Could not read pricing settings:", error);
  }
  const access = user?.role === "seeker" ? await readSubscriptionAccess(user.id) : null;
  const error = typeof query.error === "string" ? query.error.slice(0, 240) : "";
  const directConnectLabel = !directConnect.enabled ? "Off" : program.enabled ? usd(directConnect.baseFeeMinor) : `${usd(directConnect.baseFeeMinor)} required`;

  return (
    <div className="pricing-page">
      <header className="pricing-hero">
        <p className="pricing-kicker">Pricing</p>
        <h1>Pricing</h1>
      </header>
      {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}
      {access?.allow && access.programEnabled ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{access.planLabel} · {access.remaining.toLocaleString()} applications left</p> : null}
      <div className="pricing-board">
        {program.enabled ? program.plans.filter((plan) => plan.enabled).map((plan) => (
          <article key={plan.id} className={`pricing-offer${plan.id === "annual" ? " is-featured" : ""}`}>
            <p>{plan.label}</p>
            <strong>{usd(plan.priceMinor)}</strong>
            <span>{plan.applicationLimit.toLocaleString()} applications · {plan.months} {plan.months === 1 ? "month" : "months"}</span>
            {user?.role === "seeker" ? (
              <form action="/api/subscriptions" method="post">
                <input type="hidden" name="plan" value={plan.id} />
                <button type="submit">Subscribe</button>
              </form>
            ) : (
              <Link href={user ? "/seeker" : "/register?role=seeker"}>Start as talent</Link>
            )}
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
