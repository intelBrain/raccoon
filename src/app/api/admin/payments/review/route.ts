import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  let admin: Awaited<ReturnType<typeof requirePermission>>;
  try {
    admin = await requirePermission("payments:refund");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }

  const form = await request.formData();
  const paymentId = String(form.get("paymentId") || "");
  const reviewStatus = String(form.get("reviewStatus") || "");
  if (!paymentId || !["clear", "suspended"].includes(reviewStatus)) {
    return NextResponse.json({ error: "A payment and valid review status are required." }, { status: 400 });
  }
  const payment = await prisma.payment.findUnique({ where: { id: paymentId }, select: { id: true, reviewStatus: true } });
  if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });

  if (payment.reviewStatus !== reviewStatus) {
    await prisma.$transaction(async (transaction) => {
      await transaction.payment.update({ where: { id: payment.id }, data: { reviewStatus } });
      await transaction.auditLog.create({
        data: {
          action: `payment.review.${reviewStatus}`,
          entity: "Payment",
          entityId: payment.id,
          userId: admin.id,
          metadata: JSON.stringify({ previousReviewStatus: payment.reviewStatus, reviewStatus }),
        },
      });
    });
  }
  return redirectToPath("/admin?reviewUpdated=1");
}
