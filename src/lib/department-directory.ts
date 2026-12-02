import { prisma } from "@/lib/db";
import { DEPARTMENTS } from "@/lib/department-types";

export async function getDepartmentDirectory(visibleDepartment?: string | null) {
  const visible = visibleDepartment
    ? DEPARTMENTS.filter((department) => department.id === visibleDepartment)
    : DEPARTMENTS;
  const users = await prisma.user.findMany({
    where: {
      role: "admin",
      deletedAt: null,
      department: { in: visible.map((department) => department.id) },
    },
    select: { id: true, name: true, email: true, department: true, status: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });

  return visible.map((department) => ({
    ...department,
    admins: users.flatMap((user) => user.department === department.id ? [{
        userId: user.id,
        name: user.name,
        email: user.email,
        department: department.id,
        createdAt: user.createdAt.toISOString(),
        status: user.status,
      }] : []),
  }));
}
