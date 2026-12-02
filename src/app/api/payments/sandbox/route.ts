import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { fulfillPayment } from "@/lib/connections";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Sandbox payments are disabled in production." }, { status: 404 });
  }
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user || user.role !== "seeker") {
    return NextResponse.json({ error: "An active seeker account is required." }, { status: 403 });
  }
  const form = await request.formData();
  const ref = String(form.get("ref") || "");
  const method = String(form.get("method") || "card");
  if (!ref || method !== "card") {
    return NextResponse.json({ error: "Invalid sandbox payment reference." }, { status: 400 });
  }
  const providerRef = `sandbox_${method}_${ref}`;
  const payment = await prisma.payment.findFirst({
    where: { providerRef },
    include: { connection: { select: { seekerId: true } } },
  });
  if (
    !payment ||
    payment.userId !== user.id ||
    payment.method !== method ||
    payment.connection?.seekerId !== user.id ||
    payment.provider !== "stripe_sandbox" ||
    !["pending", "succeeded"].includes(payment.status)
  ) {
    return NextResponse.json({ error: "Sandbox payment not found." }, { status: 404 });
  }
  await fulfillPayment(providerRef);
  return redirectToPath("/seeker?paid=1");
}
