import { normalizeEmail } from "./email-policy.ts";
import { isDepartmentId, type DepartmentId } from "./department-types.ts";

export type DepartmentLoginIdentityInput = {
  email: string;
  name: string;
  department: DepartmentId;
};

export function parseDepartmentLoginIdentityInput(input: unknown): DepartmentLoginIdentityInput | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  const email = normalizeEmail(value.email);
  const name = typeof value.name === "string" ? value.name.trim() : "";
  const department = typeof value.department === "string" ? value.department : "";
  if (!email || name.length < 1 || name.length > 160 || !isDepartmentId(department)) return null;
  return { email, name, department };
}
