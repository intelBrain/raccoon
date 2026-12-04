import { notFound, redirect } from "next/navigation";
import { PaymentPhases } from "@/components/payment-phases";
import { Card } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { paystackPhase } from "@/lib/connections";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PaystackPayPage({
  searchParams,
}: {
  searchParams: Promise<{ connection?: string }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?redirectTo=${encodeURIComponent(`/pay/paystack?connection=${query.connection ?? ""}`)}`);
  if (!query.connection) notFound();
  const payment = await prisma.payment.findFirst({
    where: { connectionId: query.connection, provider: "paystack" },
    include: { connection: { select: { seekerId: true, job: { select: { title: true } } } } },
  });
  if (!payment || payment.userId !== user.id || payment.connection?.seekerId !== user.id) notFound();
  if (payment.status !== "pending" && payment.status !== "succeeded" && payment.status !== "failed") notFound();
  const amount = `${(payment.amountMinor / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${payment.currency}`;

  return (
    <div className="pay-page mx-auto max-w-lg">
      <Card>
        <p className="eyebrow-label">PAYSTACK</p>
        <h1 className="mt-2 text-2xl font-semibold">Direct Connect payment</h1>
        <p className="mt-2 text-sm text-slate-500">
          Pay {amount} for {payment.connection?.job?.title} on Paystack. Raccoon never asks for your PIN or card number.
        </p>
        <PaymentPhases
          connectionId={payment.connectionId ?? ""}
          initialPhase={paystackPhase(payment.status)}
          statusPath="/api/payments/paystack/status"
          continueHref="/seeker?payment=paystack-confirmed"
        />
      </Card>
    </div>
  );
}
