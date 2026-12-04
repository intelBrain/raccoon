import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { normalizeEmail } from "@/lib/email-policy";
import { prisma } from "@/lib/db";
import { can } from "@/lib/rbac";
import { hasSameOrigin } from "@/lib/request-origin";

const CURRENCIES = ["KES", "USD", "GBP", "EUR", "NGN", "ZAR"];

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const actor = await currentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    actor.role !== "admin" ||
    (!isPlatformAdmin(actor) && !can(actor.role, "hr:people", {
      department: actor.department,
      suspended: actor.status !== "active",
    }))
  ) {
    return NextResponse.json({ error: "Only the platform administrator or Human Resources can create employer accounts." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const companyName = typeof body.companyName === "string" ? body.companyName.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const currency = typeof body.currency === "string" ? body.currency : "";
  if (
    !email ||
    name.length < 2 || name.length > 160 ||
    companyName.length < 2 || companyName.length > 200 ||
    password.length < 12 || password.length > 1024 ||
    !CURRENCIES.includes(currency)
  ) {
    return NextResponse.json({
      error: "Enter a valid contact name, email, company name, supported currency, and password of at least 12 characters.",
    }, { status: 400 });
  }

  try {
    const account = await prisma.$transaction(async (transaction) => {
      const [existingAccount, departmentIdentity, pendingInvite] = await Promise.all([
        transaction.user.findUnique({ where: { email }, select: { id: true } }),
        transaction.departmentLoginIdentity.findUnique({ where: { email }, select: { id: true } }),
        transaction.employerInvite.findFirst({
          where: { email, consumedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true },
        }),
      ]);
      if (existingAccount || departmentIdentity || pendingInvite) throw new Error("EMPLOYER_EMAIL_ALREADY_IN_USE");
      const created = await transaction.user.create({
        data: {
          email,
          name,
          passwordHash: hashPassword(password),
          role: "employer",
          currency,
          kycStatus: "unverified",
          employer: { create: { companyName } },
          wallet: { create: { balance: 0, currency } },
        },
        select: { id: true, email: true, name: true, employer: { select: { companyName: true } } },
      });
      await transaction.auditLog.create({
        data: {
          action: "admin.employer.created",
          entity: "User",
          entityId: created.id,
          userId: actor.id,
          metadata: JSON.stringify({ companyName, currency, createdByDepartment: actor.department }),
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({
      created: true,
      email: account.email,
      name: account.name,
      companyName: account.employer?.companyName ?? companyName,
      signInUrl: "/login",
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "EMPLOYER_EMAIL_ALREADY_IN_USE") {
      return NextResponse.json({ error: "This email address is already in use or reserved." }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "This email address is already in use or reserved." }, { status: 409 });
    }
    console.error("Could not create the administrator-managed employer account:", error);
    return NextResponse.json({ error: "Could not create the employer account. Please try again." }, { status: 503 });
  }
}
