import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { currentUser, isPlatformAdmin, requirePermission } from "@/lib/auth";
import { getDepartmentDirectory } from "@/lib/department-directory";
import { hashPassword } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { isDepartmentId } from "@/lib/department-types";
import { hasSameOrigin } from "@/lib/request-origin";
import { normalizeEmail } from "@/lib/email-policy";

export async function GET() {
  const user = await currentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    await requirePermission("departments:read");
    const visible = await getDepartmentDirectory(user.department);
    return NextResponse.json({ departments: visible }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("Could not load the department directory:", error);
    return NextResponse.json({ error: "The department directory is temporarily unavailable." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  let actor: Awaited<ReturnType<typeof requirePermission>>;
  try {
    actor = await requirePermission("admins:create");
    if (!isPlatformAdmin(actor)) {
      return NextResponse.json({ error: "Only the platform administrator can create department logins." }, { status: 403 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 503;
    return NextResponse.json({ error: message }, { status });
  }

  try {
    let body: { identityId?: unknown; password?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const identityId = typeof body.identityId === "string" ? body.identityId : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!identityId || password.length < 12 || password.length > 1024) {
      return NextResponse.json({ error: "Choose a pending department email and enter a password of at least 12 characters." }, { status: 400 });
    }
    const passwordHash = hashPassword(password);
    const account = await prisma.$transaction(async (transaction) => {
      const identity = await transaction.departmentLoginIdentity.findUnique({ where: { id: identityId } });
      if (!identity || !isDepartmentId(identity.department)) throw new Error("DEPARTMENT_LOGIN_EMAIL_NOT_FOUND");
      if (identity.accountUserId) throw new Error("DEPARTMENT_LOGIN_EMAIL_ASSIGNED");
      const created = await transaction.user.create({
        data: {
          email: identity.email,
          name: identity.name,
          passwordHash,
          role: "admin",
          department: identity.department,
          attributes: JSON.stringify({ department: identity.department }),
        },
        select: { id: true, email: true, name: true, department: true },
      });
      const assigned = await transaction.departmentLoginIdentity.updateMany({
        where: { id: identity.id, accountUserId: null },
        data: { accountUserId: created.id, assignedAt: new Date() },
      });
      if (assigned.count !== 1) throw new Error("DEPARTMENT_LOGIN_EMAIL_ASSIGNED");
      await transaction.auditLog.create({
        data: {
          action: "department.admin.created",
          entity: "User",
          entityId: created.id,
          userId: actor.id,
          metadata: JSON.stringify({ email: created.email, department: identity.department }),
        },
      });
      await transaction.auditLog.create({
        data: {
          action: "department.login_email.assigned",
          entity: "DepartmentLoginIdentity",
          entityId: identity.id,
          userId: actor.id,
          metadata: JSON.stringify({ email: created.email, department: identity.department, accountUserId: created.id }),
        },
      });
      return created;
    });
    return NextResponse.json({
      account,
      signInPath: `/admin/departments/${account.department}`,
    }, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "DEPARTMENT_LOGIN_EMAIL_NOT_FOUND") {
      return NextResponse.json({ error: "The selected department email is unavailable." }, { status: 404 });
    }
    if (error instanceof Error && error.message === "DEPARTMENT_LOGIN_EMAIL_ASSIGNED") {
      return NextResponse.json({ error: "This department email already has login credentials." }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }
    console.error("Could not create the department administrator account:", error);
    return NextResponse.json({ error: "Could not create the department administrator account. Please try again." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const actor = await currentUser();
  if (!actor || !isPlatformAdmin(actor)) {
    return NextResponse.json({ error: "Only the platform administrator can change department logins." }, { status: actor ? 403 : 401 });
  }

  let body: { userId?: unknown; email?: unknown; name?: unknown; department?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const userId = typeof body.userId === "string" ? body.userId : "";
  const email = normalizeEmail(body.email);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const department = typeof body.department === "string" ? body.department : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (
    !userId ||
    !email ||
    name.length === 0 ||
    name.length > 160 ||
    password.length < 12 ||
    password.length > 1024 ||
    !isDepartmentId(department)
  ) {
    return NextResponse.json({ error: "Enter a valid work email, name, department, and password of at least 12 characters." }, { status: 400 });
  }

  try {
    const target = await prisma.user.findFirst({
      where: { id: userId, role: "admin", department: { not: null }, deletedAt: null },
      select: { id: true },
    });
    if (!target) return NextResponse.json({ error: "Department account not found." }, { status: 404 });
    const account = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.user.update({
        where: { id: target.id },
        data: { email, name, department, attributes: JSON.stringify({ department }), passwordHash: hashPassword(password) },
        select: { id: true, email: true, name: true, department: true },
      });
      await transaction.departmentLoginIdentity.upsert({
        where: { accountUserId: target.id },
        update: { email, name, department },
        create: {
          email,
          name,
          department,
          createdById: actor.id,
          accountUserId: target.id,
          assignedAt: new Date(),
        },
      });
      await transaction.session.deleteMany({ where: { userId: target.id } });
      await transaction.auditLog.create({
        data: {
          action: "department.admin.credentials.updated",
          entity: "User",
          entityId: target.id,
          userId: actor.id,
          metadata: JSON.stringify({ email, department }),
        },
      });
      return updated;
    });
    return NextResponse.json({ account, signInPath: `/admin/departments/${account.department}` }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }
    console.error("Could not update the department administrator login:", error);
    return NextResponse.json({ error: "Could not update the department login. Please try again." }, { status: 503 });
  }
}
