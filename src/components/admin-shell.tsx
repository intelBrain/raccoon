import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin-nav";
import { AdminGoldBadge } from "@/components/verified-badge";

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="admin-shell">
      <div className="admin-shell-top ops-top">
        <div>
          <p className="admin-shell-user">CTO <AdminGoldBadge size="sm" /></p>
        </div>
        <form className="fl-search" action="/admin/users" method="get">
          <label className="ops-sr" htmlFor="platform-q">Search users</label>
          <input id="platform-q" name="q" placeholder="Search users by name or email" maxLength={120} />
          <button type="submit">Search</button>
        </form>
      </div>
      <div className="admin-shell-body">
        <AdminNav />
        <div className="admin-main">{children}</div>
      </div>
    </div>
  );
}
