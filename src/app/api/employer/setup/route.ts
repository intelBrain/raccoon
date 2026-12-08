import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { hashPassword, sha256 } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { can } from "@/lib/rbac";
import { hasSameOrigin } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  try {
    let body: { token?: unknown; password?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    if (
      typeof body.token !== "string" ||
      !/^[\da-f]{64}$/i.test(body.token) ||
      typeof body.password !== "string" ||
      body.password.length < 12 ||
      body.password.length > 1024
    ) {
      return NextResponse.json({ error: "Invite token and a password of at least 12 characters are required." }, { status: 400 });
    }

    const passwordHash = hashPassword(body.password);
    const now = new Date();
    await prisma.$transaction(async (transaction) => {
      const invite = await transaction.employerInvite.findUnique({ where: { tokenHash: sha256(body.token as string) } });
      if (!invite || invite.consumedAt || invite.expiresAt <= now) throw new Error("EMPLOYER_INVITE_INVALID");

      const issuer = await transaction.user.findUnique({
        where: { id: invite.createdById },
        select: { id: true, role: true, department: true, status: true },
      });
      if (
        !issuer ||
        issuer.role !== "admin" ||
        issuer.status !== "active" ||
        !can("admin", "hr:people", { department: issuer.department, suspended: issuer.status !== "active" })
      ) {
        throw new Error("EMPLOYER_INVITE_ISSUER_UNAUTHORIZED");
      }
      if (await transaction.user.findUnique({ where: { email: invite.email }, select: { id: true } })) {
        throw new Error("EMPLOYER_ACCOUNT_ALREADY_EXISTS");
      }

      const claimed = await transaction.employerInvite.updateMany({
        where: { id: invite.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) throw new Error("EMPLOYER_INVITE_INVALID");

      const account = await transaction.user.create({
        data: {
          email: invite.email,
          name: invite.name,
          passwordHash,
          role: "employer",
          currency: invite.currency,
          kycStatus: "unverified",
          employer: { create: { companyName: invite.companyName } },
          wallet: { create: { balance: 0, currency: invite.currency } },
        },
        select: { id: true },
      });
      await transaction.auditLog.create({
        data: {
          action: "hr.employer.created",
          entity: "User",
          entityId: account.id,
          userId: invite.createdById,
          metadata: JSON.stringify({ companyName: invite.companyName }),
        },
      });
    });

    return NextResponse.json({ created: true, signInUrl: "/login?created=employer" }, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EMPLOYER_INVITE_INVALID") {
      return NextResponse.json({ error: "This invitation is invalid, expired, or already used." }, {
        status: 404,
        headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
      });
    }
    if (code === "EMPLOYER_INVITE_ISSUER_UNAUTHORIZED") {
      return NextResponse.json({ error: "This invitation issuer is no longer authorized." }, { status: 403 });
    }
    if (
      code === "EMPLOYER_ACCOUNT_ALREADY_EXISTS" ||
      (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
    ) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }
    console.error("Could not complete the HR employer setup:", error);
    return NextResponse.json({ error: "Could not complete business account setup. Please try again." }, {
      status: 503,
      headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
  }
}
