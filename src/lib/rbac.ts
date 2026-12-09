export const ROLES = ["seeker", "employer", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = {
  "jobs:read": ["seeker", "employer", "admin"],
  "jobs:create": ["employer", "admin"],
  "jobs:moderate": ["admin"],
  "applications:create": ["seeker", "admin"],
  "applications:manage": ["employer", "admin"],
  "connections:create": ["seeker", "employer", "admin"],
  "wallet:manage": ["seeker", "employer", "admin"],
  "admin:panel": ["admin"],
  "kyc:review": ["admin"],
  "payments:refund": ["admin"],
  "platform:payments": ["admin"],
  "oversight:money": ["admin"],
  "users:delete": ["admin"],
  "platform:fees": ["admin"],
  "fees:direct-connect": ["admin"],
  "fees:subscription": ["admin"],
  "site:promos": ["admin"],
  "portfolio:revoke": ["admin"],
  "departments:read": ["admin"],
  "departments:workspace": ["admin"],
  "departments:inbox:read": ["admin"],
  "admins:create": ["admin"],
  "hr:people": ["admin"],
  "hr:documents": ["admin"],
  "hr:jobs": ["admin"],
  "finance:read": ["admin"],
  "finance:accounts": ["admin"],
  "it:accounts": ["admin"],
  "it:audit": ["admin"],
  "legal:records": ["admin"],
  "legal:enforce": ["admin"],
  "site:social": ["admin"],
  "site:hero": ["admin"],
  "guide:edit": ["admin"],
  "site:feedback": ["admin"],
  "pathways:manage": ["admin"],
} as const;

export type Permission = keyof typeof PERMISSIONS;

const DEPARTMENT_PERMISSIONS: Partial<Record<Permission, readonly string[]>> = {
  "departments:workspace": ["finance", "human-resources", "legal", "accounting", "it"],
  "departments:inbox:read": ["finance", "human-resources", "legal", "accounting", "it"],
  "hr:people": ["human-resources"],
  "hr:documents": ["human-resources"],
  "hr:jobs": ["human-resources"],
  "finance:read": ["finance", "accounting"],
  "finance:accounts": ["finance", "accounting"],
  "oversight:money": ["finance", "accounting"],
  "it:accounts": ["it"],
  "it:audit": ["it"],
  "legal:records": ["legal"],
  "legal:enforce": ["legal"],
  "site:social": ["human-resources", "it"],
  "site:hero": ["human-resources"],
  "guide:edit": ["human-resources"],
  "site:feedback": ["human-resources"],
  "fees:direct-connect": ["human-resources", "finance", "accounting"],
  "fees:subscription": ["human-resources"],
  "site:promos": ["human-resources"],
  "pathways:manage": ["human-resources"],
};

export function can(role: string, permission: Permission, attributes?: Record<string, unknown>) {
  const allowed = PERMISSIONS[permission] as readonly string[];
  if (!allowed.includes(role)) return false;
  if (attributes?.suspended) return false;
  const department = attributes?.department;
  if (role === "admin" && typeof department === "string" && department.length > 0) {
    if (permission === "departments:read") return true;
    if (permission === "admins:create") return false;
    return DEPARTMENT_PERMISSIONS[permission]?.includes(department) ?? false;
  }
  if (permission === "jobs:create" && attributes?.kycStatus === "rejected") return false;
  return true;
}
