import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin-shell";
import { currentUser, isPlatformAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PlatformControlLayout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!isPlatformAdmin(user)) redirect(user.role === "admin" ? "/admin/departments" : "/");
  return <AdminShell name={user.name}>{children}</AdminShell>;
}
