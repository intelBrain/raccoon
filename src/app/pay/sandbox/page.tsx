import { notFound, redirect } from "next/navigation";
import { Button, Card } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function SandboxPay({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; method?: string }>;
}) {
  const q = await searchParams;
  if (process.env.NODE_ENV === "production") notFound();
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "seeker") notFound();
  if (!q.ref || q.method !== "card") notFound();
  const payment = await prisma.payment.findFirst({
    where: { providerRef: `sandbox_${q.method}_${q.ref}` },
    include: { connection: { select: { seekerId: true, job: { select: { title: true } } } } },
  });
  if (
    !payment ||
    payment.userId !== user.id ||
    payment.method !== q.method ||
    payment.connection?.seekerId !== user.id ||
    !payment.provider.endsWith("_sandbox")
  ) notFound();
  if (payment.status === "succeeded") redirect("/seeker?paid=1");
  if (payment.status !== "pending") notFound();
  return (
    <div className="pay-page mx-auto max-w-lg">
      <Card>
        <h1 className="text-2xl font-semibold">Sandbox checkout</h1>
        <p className="mt-2 text-sm text-slate-400">
          Local testing only. Confirming simulates a successful card payment for {payment.connection?.job?.title}.
        </p>
        <p className="mt-3 text-lg font-semibold">
          {new Intl.NumberFormat(undefined, { style: "currency", currency: payment.currency }).format(payment.amountMinor / 100)}
        </p>
        <form className="mt-6" action="/api/payments/sandbox" method="post">
          <input type="hidden" name="ref" value={q.ref ?? ""} />
          <input type="hidden" name="method" value={q.method ?? "card"} />
          <Button type="submit">Confirm card sandbox payment</Button>
        </form>
      </Card>
    </div>
  );
}
