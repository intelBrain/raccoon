import { NextResponse } from "next/server";
import { ensureAccountCodes } from "@/lib/account-id";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { csvRow } from "@/lib/payments/export";

const PAGE_SIZE = 500;

export async function GET() {
  try {
    await requirePermission("payments:refund");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        await ensureAccountCodes(prisma);
        controller.enqueue(encoder.encode("\uFEFF"));
        controller.enqueue(encoder.encode(csvRow([
          "Payment ID",
          "Provider reference",
          "Provider",
          "Method",
          "Payment status",
          "Review status",
          "Amount (minor units)",
          "Currency",
          "Account ID",
          "User name",
          "User email",
          "Created at (UTC)",
        ])));

        let cursor: string | undefined;
        while (true) {
          const rows = await prisma.payment.findMany({
            take: PAGE_SIZE,
            ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            include: { user: { select: { name: true, email: true, accountCode: true } } },
          });
          for (const payment of rows) {
            controller.enqueue(encoder.encode(csvRow([
              payment.id,
              payment.providerRef,
              payment.provider,
              payment.method,
              payment.status,
              payment.reviewStatus,
              payment.amountMinor,
              payment.currency,
              payment.user.accountCode,
              payment.user.name,
              payment.user.email,
              payment.createdAt.toISOString(),
            ])));
          }
          if (rows.length < PAGE_SIZE) break;
          cursor = rows[rows.length - 1].id;
        }
        controller.close();
      } catch (error) {
        console.error("Could not export the payment ledger:", error);
        controller.error(error);
      }
    },
  });

  return new Response(body, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="raccoon-payment-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Content-Type": "text/csv; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
