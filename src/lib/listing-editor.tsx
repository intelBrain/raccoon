import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { isPlatformAdmin, requirePermission } from "@/lib/auth";

export async function requireListingEditor() {
  try {
    return await requirePermission("hr:jobs");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    redirect(message === "Forbidden" ? "/admin/departments" : "/login");
  }
}

export function ListingFrame({
  user,
  children,
}: {
  user: { role: string; department?: string | null; name: string };
  children: ReactNode;
}) {
  if (isPlatformAdmin(user)) return <AdminShell name={user.name}>{children}</AdminShell>;
  return children;
}
