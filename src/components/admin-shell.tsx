import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin-nav";

export function AdminShell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="admin-shell">
      <div className="admin-shell-top">
        <p className="admin-shell-kicker">Platform</p>
        <p className="admin-shell-user">{name}</p>
      </div>
      <div className="admin-shell-body">
        <AdminNav />
        <div className="admin-main">{children}</div>
      </div>
    </div>
  );
}
