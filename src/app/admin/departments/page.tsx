import { redirect } from "next/navigation";
import { currentUser, isPlatformAdmin, requirePermission } from "@/lib/auth";
import { getDepartmentDirectory } from "@/lib/department-directory";
import type { DepartmentRecord } from "@/lib/department-types";
import { can } from "@/lib/rbac";
import { DEPARTMENTS } from "@/lib/department-types";
import Link from "next/link";
import { AdminDepartmentManagement } from "@/components/admin-department-management";
import { FlBrand, FlUser } from "@/components/ops-shell";

export const dynamic = "force-dynamic";

export default async function AdminDepartmentsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/");
  try {
    await requirePermission("departments:read");
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") redirect("/");
    throw error;
  }
  let availableDepartments: DepartmentRecord[] = [];
  let directoryError: string | null = null;
  try {
    availableDepartments = await getDepartmentDirectory(user.department);
  } catch (error) {
    console.error("Could not load department directory from the application database:", error);
    availableDepartments = [];
    directoryError = "The department directory could not be loaded. Check the application database connection and retry.";
  }
  const departments = user.department
    ? availableDepartments.filter((item) => item.id === user.department)
    : availableDepartments;
  const managedDepartments = isPlatformAdmin(user)
    ? DEPARTMENTS.map((department) => ({ ...department, admins: [] }))
    : departments;
  return (
    <main className="fl-app fl-directory">
      <header className="fl-bar">
        <FlBrand title="Departments" detail={DEPARTMENTS.find((item) => item.id === user.department)?.name ?? "CTO"} />
        <FlUser name={isPlatformAdmin(user) ? "CTO" : user.name} />
      </header>
      <div className="fl-directory-main">
      <header className="fl-page-head">
        <h1>Departments</h1>
        <p className="mt-2 text-sm text-slate-500">
          Manage department workspaces and access. Each department account is restricted to its assigned workspace; only the platform administrator can create or change department logins.
        </p>
        {isPlatformAdmin(user) ? (
          <Link className="quiet-link mt-4 text-sm" href="/admin/password">Change platform admin password</Link>
        ) : (
          <p className="mt-4 text-sm text-slate-500">Department login details are managed by the platform administrator.</p>
        )}
      </header>
      <AdminDepartmentManagement
        departments={departments}
        managedDepartments={managedDepartments}
        directoryError={directoryError}
        canManageAdmins={isPlatformAdmin(user)}
        canCreateAccounts={can("admin", "admins:create", {
          department: user.department,
          suspended: user.status !== "active",
        })}
      />
      </div>
    </main>
  );
}
