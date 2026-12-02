import { NextRequest, NextResponse } from "next/server";
import { can } from "@/lib/rbac";
import { sha256 } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { hasSameOrigin } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  try {
    let body: { token?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    if (typeof body.token !== "string" || !/^[\da-f]{64}$/i.test(body.token)) {
      return NextResponse.json({ error: "A valid employer invitation link is required." }, { status: 400 });
    }

    const invite = await prisma.employerInvite.findUnique({ where: { tokenHash: sha256(body.token) } });
    if (!invite || invite.consumedAt || invite.expiresAt <= new Date()) {
      return NextResponse.json({ error: "This invitation is invalid, expired, or already used." }, {
        status: 404,
        headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
      });
    }
    const issuer = await prisma.user.findUnique({
      where: { id: invite.createdById },
      select: { role: true, department: true, status: true },
    });
    if (
      !issuer ||
      issuer.role !== "admin" ||
      issuer.status !== "active" ||
      !can("admin", "hr:people", { department: issuer.department, suspended: issuer.status !== "active" })
    ) {
      return NextResponse.json({ error: "This invitation issuer is no longer authorized." }, { status: 403 });
    }

    return NextResponse.json({
      email: invite.email,
      name: invite.name,
      company_name: invite.companyName,
      currency: invite.currency,
      expires_at: Math.floor(invite.expiresAt.getTime() / 1000),
    }, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    console.error("Could not verify the HR employer invite:", error);
    return NextResponse.json({ error: "Invitation verification is temporarily unavailable." }, {
      status: 503,
      headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
  }
}
