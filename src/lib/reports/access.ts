import { canAccessDepartment, isDepartmentId } from "../department-types.ts";

const SCOPES = ["operations", "payments", "employer", "seeker", "finance", "human-resources", "legal", "accounting", "it"] as const;

export function reportDecision(
  scope: string,
  format: string | null,
  user: { role: string; department: string | null } | null,
) {
  if ((format !== "xlsx" && format !== "pdf") || !SCOPES.includes(scope as (typeof SCOPES)[number])) return 404;
  if (!user) return 401;
  if (scope === "operations" || scope === "payments") return user.role === "admin" && !user.department ? 200 : 403;
  if (scope === "employer" || scope === "seeker") return user.role === scope ? 200 : 403;
  if (!isDepartmentId(scope) || user.role !== "admin" || !canAccessDepartment(user.department, scope)) return 403;
  return 200;
}
