export const DEPARTMENTS = [
  { id: "finance", name: "Finance", description: "Financial planning and finance operations." },
  { id: "human-resources", name: "Human Resources", description: "People operations and hiring." },
  { id: "legal", name: "Legal", description: "Legal operations, policies, and compliance." },
  { id: "accounting", name: "Accounting", description: "Accounting and financial records." },
  { id: "it", name: "IT", description: "Technology operations and account administration." },
] as const;

export type DepartmentId = (typeof DEPARTMENTS)[number]["id"];

export type DepartmentRecord = {
  id: DepartmentId;
  name: string;
  description: string;
  admins: Array<{ userId: string; name: string; email: string; department: string; createdAt: string; status?: string }>;
};

export function isDepartmentId(value: string): value is DepartmentId {
  return DEPARTMENTS.some((department) => department.id === value);
}

export function canAccessDepartment(userDepartment: string | null | undefined, requestedDepartment: DepartmentId) {
  return !userDepartment || userDepartment === requestedDepartment;
}
