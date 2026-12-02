import { Card } from "@/components/ui";

export default function PricingPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">Pricing</h1>
      <p className="max-w-2xl text-slate-400">
        Browsing roles is free. Direct Connect shows a one-time fee for the selected role before you confirm;
        that fee unlocks the connection feature, not a job or interview. Recurring subscriptions and live
        external checkout are not available in the current release.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ["Browse", "Search open jobs and review role details at no charge."],
          ["Direct Connect", "A role-specific connection fee is shown before checkout. Apply after the paid connection is active."],
          ["Raccoon Inc. subscriptions", "Recurring subscription plans are not active yet. No subscription will be charged by this page."],
        ].map(([title, body]) => (
          <Card key={title}>
            <h2 className="text-xl font-medium">{title}</h2>
            <p className="mt-2 text-sm text-slate-400">{body}</p>
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="font-medium">Payment availability</h2>
        <p className="mt-2 text-sm text-slate-500">
          Card checkout is handled by Stripe when the deployment has Stripe credentials and webhook verification
          configured. The local development checkout is only a simulation. M-Pesa and Binance Pay are not offered,
          and recurring subscriptions are not active. A wallet balance is an internal ledger value, not a bank payment.
        </p>
      </Card>
    </div>
  );
}
