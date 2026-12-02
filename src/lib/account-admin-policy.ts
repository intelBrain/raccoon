export const ACCOUNT_STATUSES = ["active", "suspended", "blocked"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export type ManagedAccount = {
  id: string;
  role: string;
  department: string | null;
};

export function parseAccountStatus(value: unknown): AccountStatus | null {
  return typeof value === "string" && ACCOUNT_STATUSES.some((status) => status === value)
    ? value as AccountStatus
    : null;
}

export function canPlatformAdminChangeAccountStatus(actorId: string, target: ManagedAccount) {
  if (target.id === actorId) return false;
  if (target.role === "seeker" || target.role === "employer") return true;
  return target.role === "admin" && Boolean(target.department);
}
