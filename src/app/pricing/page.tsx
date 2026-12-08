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
      body: "Base fee to apply. 5% after you are paid.",
      href: "/jobs",
      action: "See a role",
      featured: true,
    },
    {
      kicker: "03",
      title: "Subscriptions",
      body: "Not active. This page does not charge a subscription.",
      href: "/direct-connect-policy",
      action: "Read the policy",
    },
  ];

  return (
    <div className="pricing-page space-y-8">
      <header className="pricing-hero">
        <h1 className="text-4xl font-semibold tracking-tight">Pricing</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">Browsing is free. The base fee completes an application. 5% is due after you are paid.</p>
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
          The base fee opens the application. The 5% is a separate payment after the talent is paid. Binance Pay is not offered.
        </p>
      </Card>
    </div>
  );
}
