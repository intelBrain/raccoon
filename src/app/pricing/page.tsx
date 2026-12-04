import { Card } from "@/components/ui";
import Link from "next/link";

export default function PricingPage() {
  const plans = [
    {
      kicker: "01",
      title: "Browse",
      body: "Search open jobs and review role details at no charge.",
      href: "/jobs",
      action: "Browse jobs",
    },
    {
      kicker: "02",
      title: "Direct Connect",
      body: "A role-specific connection fee is shown before checkout. Apply after the paid connection is active.",
      href: "/jobs",
      action: "See a role",
      featured: true,
    },
    {
      kicker: "03",
      title: "Subscriptions",
      body: "Recurring subscription plans are not active yet. This page will not charge a subscription.",
      href: "/direct-connect-policy",
      action: "Read the policy",
    },
  ];

  return (
    <div className="pricing-page space-y-8">
      <header className="pricing-hero">
        <p className="eyebrow-label">CLEAR BEFORE YOU PAY</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">Pricing</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">
          Browsing roles is free. Direct Connect shows a one-time fee for the selected role before you confirm.
          That fee unlocks the connection, not a job or an interview.
        </p>
      </header>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((plan) => (
          <Card key={plan.title} className={plan.featured ? "pricing-plan pricing-plan-featured" : "pricing-plan"}>
            <span className="feature-index">{plan.kicker}</span>
            <h2 className="mt-4 text-xl font-semibold">{plan.title}</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--secondary)]">{plan.body}</p>
            <Link className="quiet-link mt-5 inline-flex text-sm" href={plan.href}>{plan.action}</Link>
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="font-semibold">How payment works</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--secondary)]">
          Direct Connect fees are collected by Paystack. Enter any PIN on the Paystack page. The connection opens only after the signed Paystack webhook matches the amount, currency, and payment reference.
          Binance Pay is not offered. A wallet balance is an internal ledger value, not a bank payment.
        </p>
      </Card>
    </div>
  );
}
