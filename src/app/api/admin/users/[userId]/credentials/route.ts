import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { normalizeEmail } from "@/lib/email-policy";
import { prisma } from "@/lib/db";
import { hasSameOrigin } from "@/lib/request-origin";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const actor = await currentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isPlatformAdmin(actor)) return NextResponse.json({ error: "Only the platform administrator can edit user credentials." }, { status: 403 });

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
  const { userId } = await params;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (name.length < 2 || name.length > 160 || !email || (password && (password.length < 12 || password.length > 1024))) {
    return NextResponse.json({ error: "Enter a valid name, email, and optional password of at least 12 characters." }, { status: 400 });
  }

  try {
    const target = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null, role: { in: ["seeker", "employer"] } },
      select: { id: true, email: true, name: true, role: true },
    });
    if (!target) return NextResponse.json({ error: "User account not found." }, { status: 404 });
    const reservedIdentity = await prisma.departmentLoginIdentity.findUnique({
      where: { email },
      select: { accountUserId: true },
    });
    if (reservedIdentity && reservedIdentity.accountUserId !== target.id) {
      return NextResponse.json({ error: "This email is reserved for a department login." }, { status: 409 });
    }
    const data: { name: string; email: string; passwordHash?: string } = { name, email };
    if (password) data.passwordHash = hashPassword(password);
    await prisma.$transaction(async (transaction) => {
      await transaction.user.update({ where: { id: target.id }, data });
      if (email !== target.email || password) {
        await transaction.session.deleteMany({ where: { userId: target.id } });
      }
      await transaction.auditLog.create({
        data: {
          action: "platform.user.credentials.updated",
          entity: "User",
          entityId: target.id,
          userId: actor.id,
          metadata: JSON.stringify({
            changed: {
              name: name !== target.name,
              email: email !== target.email,
              password: Boolean(password),
            },
            role: target.role,
          }),
        },
      });
    });
    return NextResponse.json({ updated: true, name, email }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "An account already uses this email address." }, { status: 409 });
    }
    console.error("Could not update user credentials:", error);
    return NextResponse.json({ error: "Could not update user credentials. Please try again." }, { status: 503 });
  }
}
