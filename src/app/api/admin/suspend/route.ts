import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { canPlatformAdminChangeAccountStatus, parseAccountStatus } from "@/lib/account-admin-policy";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  let admin: Awaited<ReturnType<typeof requirePermission>>;
  try {
    admin = await requirePermission("admin:panel");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }
  const form = await request.formData();
  const userId = String(form.get("userId") || "");
  const status = parseAccountStatus(form.get("status"));
  const returnTo = String(form.get("returnTo") || "");
  if (!userId || !status) {
    return NextResponse.json({ error: "A user and valid account status are required." }, { status: 400 });
  }
  if (userId === admin.id) {
    return NextResponse.json({ error: "You cannot change your own administrator account status." }, { status: 400 });
  }
  const target = await prisma.user.findFirst({
    where: {
      id: userId,
      deletedAt: null,
      OR: [
        { role: { in: ["seeker", "employer"] } },
        { role: "admin", department: { not: null } },
      ],
    },
    select: { id: true, role: true, department: true },
  });
  if (!target || !canPlatformAdminChangeAccountStatus(admin.id, target)) {
    return NextResponse.json({ error: "User account not found." }, { status: 404 });
  }
  await prisma.$transaction(async (transaction) => {
    await transaction.user.update({ where: { id: userId }, data: { status } });
    if (status !== "active") {
      await transaction.session.deleteMany({ where: { userId } });
    }
    await transaction.auditLog.create({
      data: {
        action: "platform.account.status",
        entity: "User",
        entityId: userId,
        userId: admin.id,
        metadata: JSON.stringify({ status, department: target.department, role: target.role }),
      },
    });
  });
  const destination = returnTo === "/admin/departments" ? "/admin/departments" : "/admin?accountUpdated=1";
  return redirectToPath(destination);
}
