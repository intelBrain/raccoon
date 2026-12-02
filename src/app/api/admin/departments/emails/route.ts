import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin } from "@/lib/request-origin";
import { parseDepartmentLoginIdentityInput } from "@/lib/department-login-identity";

async function platformAdminResponse() {
  const actor = await currentUser();
  if (!actor) return { actor: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!isPlatformAdmin(actor)) {
    return { actor: null, response: NextResponse.json({ error: "Only the platform administrator can create department login emails." }, { status: 403 }) };
  }
  return { actor, response: null };
}

export async function GET() {
  const { response } = await platformAdminResponse();
  if (response) return response;
  try {
    const identities = await prisma.departmentLoginIdentity.findMany({
      where: { accountUserId: null },
      select: { id: true, email: true, name: true, department: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ identities }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load department login emails:", error);
    return NextResponse.json({ error: "Department login emails are temporarily unavailable." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const { actor, response } = await platformAdminResponse();
  if (response) return response;
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const input = parseDepartmentLoginIdentityInput(body);
  if (!input) {
    return NextResponse.json({ error: "Enter a valid name, email address, and department." }, { status: 400 });
  }

  try {
    const identity = await prisma.$transaction(async (transaction) => {
      const existingAccount = await transaction.user.findUnique({ where: { email: input.email }, select: { id: true } });
      const existingIdentity = await transaction.departmentLoginIdentity.findUnique({ where: { email: input.email }, select: { id: true } });
      const pendingEmployerInvite = await transaction.employerInvite.findFirst({
        where: { email: input.email, consumedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true },
      });
      if (existingAccount || existingIdentity || pendingEmployerInvite) {
        throw new Error("DEPARTMENT_LOGIN_EMAIL_EXISTS");
      }
      const created = await transaction.departmentLoginIdentity.create({
        data: { ...input, createdById: actor.id },
        select: { id: true, email: true, name: true, department: true, createdAt: true },
      });
      await transaction.auditLog.create({
        data: {
          action: "department.login_email.created",
          entity: "DepartmentLoginIdentity",
          entityId: created.id,
          userId: actor.id,
          metadata: JSON.stringify({ email: created.email, department: created.department }),
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ identity }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (
      (error instanceof Error && error.message === "DEPARTMENT_LOGIN_EMAIL_EXISTS") ||
      (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
    ) {
      return NextResponse.json({ error: "This email address is already in use or reserved." }, { status: 409 });
    }
    console.error("Could not create department login email:", error);
    return NextResponse.json({ error: "Could not create the department login email." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const { actor, response } = await platformAdminResponse();
  if (response) return response;
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { id?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Choose a pending department email." }, { status: 400 });

  try {
    await prisma.$transaction(async (transaction) => {
      const identity = await transaction.departmentLoginIdentity.findUnique({ where: { id } });
      if (!identity) throw new Error("DEPARTMENT_LOGIN_EMAIL_NOT_FOUND");
      if (identity.accountUserId) throw new Error("DEPARTMENT_LOGIN_EMAIL_ASSIGNED");
      const deleted = await transaction.departmentLoginIdentity.deleteMany({
        where: { id, accountUserId: null },
      });
      if (deleted.count !== 1) throw new Error("DEPARTMENT_LOGIN_EMAIL_ASSIGNED");
      await transaction.auditLog.create({
        data: {
          action: "department.login_email.removed",
          entity: "DepartmentLoginIdentity",
          entityId: identity.id,
          userId: actor.id,
          metadata: JSON.stringify({ email: identity.email, department: identity.department }),
        },
      });
    });
    return NextResponse.json({ removed: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "DEPARTMENT_LOGIN_EMAIL_NOT_FOUND") {
      return NextResponse.json({ error: "Department login email not found." }, { status: 404 });
    }
    if (error instanceof Error && error.message === "DEPARTMENT_LOGIN_EMAIL_ASSIGNED") {
      return NextResponse.json({ error: "This email already belongs to an account and cannot be removed here." }, { status: 409 });
    }
    console.error("Could not remove department login email:", error);
    return NextResponse.json({ error: "Could not remove the department login email." }, { status: 503 });
  }
}
