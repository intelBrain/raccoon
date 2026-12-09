"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin", "Overview"],
  ["/admin#post-work", "Post work"],
  ["/admin/users", "Users"],
  ["/admin/work", "Work"],
  ["/admin/listings", "Postings"],
  ["/admin/payments", "Payments"],
  ["/admin/disputes", "Disputes"],
  ["/admin/portfolio", "Outcome cards"],
  ["/admin/settings", "Settings"],
  ["/admin/audit", "System log"],
  ["/admin/records", "Records"],
  ["/admin/departments", "Departments"],
  ["/admin/password", "Account security"],
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="admin-sidebar" aria-label="Platform control">
      <p className="admin-sidebar-label">Platform</p>
      <ul>
        {LINKS.map(([href, label]) => {
          const active = href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined}>{label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
