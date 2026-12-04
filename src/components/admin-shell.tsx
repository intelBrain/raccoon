import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin-nav";

export function AdminShell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="admin-shell">
      <input id="admin-nav-toggle" className="admin-nav-state" type="checkbox" />
      <div className="admin-shell-top">
        <label className="admin-nav-button" htmlFor="admin-nav-toggle">Sections</label>
        <p>Platform control · {name}</p>
      </div>
      <div className="admin-shell-body">
        <AdminNav />
        <div className="admin-main">{children}</div>
      </div>
    </div>
  );
}
