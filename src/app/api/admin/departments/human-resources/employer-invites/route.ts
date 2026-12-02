import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireDepartmentPermission } from "@/lib/auth";
import { randomToken, sha256 } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { hasSameOrigin } from "@/lib/request-origin";
import { normalizeEmail } from "@/lib/email-policy";

const CURRENCIES = ["KES", "USD", "GBP", "EUR", "NGN", "ZAR"];

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  let actor: Awaited<ReturnType<typeof requireDepartmentPermission>>;
  try {
    actor = await requireDepartmentPermission("hr:people", "human-resources");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }

  try {
    let body: { email?: unknown; name?: unknown; companyName?: unknown; currency?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const email = normalizeEmail(body.email);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const companyName = typeof body.companyName === "string" ? body.companyName.trim() : "";
    const currency = typeof body.currency === "string" ? body.currency : "";
    if (
      !email ||
      name.length < 2 ||
      name.length > 160 ||
      companyName.length < 2 ||
      companyName.length > 200 ||
      !CURRENCIES.includes(currency)
    ) {
      return NextResponse.json({ error: "Enter a valid name, work email, company name, and supported currency." }, { status: 400 });
    }
    const token = randomToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await prisma.$transaction(async (transaction) => {
      const existingAccount = await transaction.user.findUnique({ where: { email }, select: { id: true } });
      const departmentIdentity = await transaction.departmentLoginIdentity.findUnique({ where: { email }, select: { id: true } });
      const pendingInvite = await transaction.employerInvite.findFirst({
        where: { email, consumedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true },
      });
      if (existingAccount || departmentIdentity || pendingInvite) {
        throw new Error("EMPLOYER_EMAIL_ALREADY_IN_USE");
      }
      await transaction.employerInvite.create({
        data: {
          tokenHash: sha256(token),
          email,
          name,
          companyName,
          currency,
          createdById: actor.id,
          expiresAt,
        },
      });
      await transaction.auditLog.create({
        data: {
          action: "hr.employer.invited",
          entity: "EmployerInvite",
          userId: actor.id,
          metadata: JSON.stringify({ email, companyName, currency, expiresAt: expiresAt.toISOString() }),
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const setupUrl = new URL("/employer/setup", request.nextUrl.origin);
    setupUrl.hash = token;
    return NextResponse.json({
      setupPath: `${setupUrl.pathname}${setupUrl.hash}`,
      expiresAt: Math.floor(expiresAt.getTime() / 1000),
    }, {
      status: 201,
      headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "EMPLOYER_EMAIL_ALREADY_IN_USE") {
      return NextResponse.json({ error: "This email address is already in use or reserved." }, { status: 409 });
    }
    console.error("Could not create the HR employer invite:", error);
    return NextResponse.json({ error: "Could not create the employer invite. Please try again." }, { status: 503 });
  }
}
