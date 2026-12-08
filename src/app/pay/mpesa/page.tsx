import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function MpesaPayPage({
  searchParams,
}: {
  searchParams: Promise<{ connection?: string; error?: string }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login?redirectTo=/pricing");
  if (!query.connection) notFound();
  const payment = await prisma.payment.findFirst({
    where: { connectionId: query.connection, provider: "mpesa", method: "mpesa" },
    select: { id: true, userId: true, connection: { select: { seekerId: true, job: { select: { title: true } } } } },
  });
  if (!payment || payment.userId !== user.id || payment.connection?.seekerId !== user.id) notFound();

  return (
    <div className="pay-page mx-auto max-w-lg">
      <Card>
        <p className="text-sm font-medium text-slate-500">Payment method retired</p>
        <h1 className="mt-2 text-2xl font-semibold">M-Pesa is no longer used</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Raccoon does not collect the Direct Connect fee for {payment.connection?.job?.title ?? "this role"} by M-Pesa, and it does not ask you to send money to a phone number. Pay the Direct Connect fee instead.
        </p>
        <Link href="/pricing" className="button-primary mt-5 inline-flex rounded-xl px-4 py-2 text-sm font-semibold">View Direct Connect pricing</Link>
      </Card>
    </div>
  );
}
