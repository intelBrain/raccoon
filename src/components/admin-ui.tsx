import Link from "next/link";
import type { ReactNode } from "react";

export function shortDate(date: Date) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function AdminFlash({ notice, error }: { notice?: string; error?: string }) {
  if (!notice && !error) return null;
  return (
    <div className="admin-flashes">
      {notice ? <p role="status" className="admin-flash is-good">{notice}</p> : null}
      {error ? <p role="alert" className="admin-flash is-issue">{error}</p> : null}
    </div>
  );
}

export function StatusPill({ tone, children }: { tone: "good" | "pending" | "issue" | "neutral"; children: ReactNode }) {
  return <span className={`admin-pill is-${tone}`}>{children}</span>;
}

export function AdminEmpty({ children }: { children: ReactNode }) {
  return <p className="admin-empty">{children}</p>;
}

export function AdminTable({ children }: { children: ReactNode }) {
  return (
    <div className="admin-table-scroll">
      <table className="admin-table">{children}</table>
    </div>
  );
}

export function SortLink({ href, label, active, dir }: { href: string; label: string; active: boolean; dir: "asc" | "desc" }) {
  return (
    <Link href={href}>
      {label}
      {active ? <span aria-hidden="true">{dir === "asc" ? " ↑" : " ↓"}</span> : null}
    </Link>
  );
}

export function AdminPager({
  label,
  page,
  pages,
  start,
  end,
  total,
  previousHref,
  nextHref,
}: {
  label: string;
  page: number;
  pages: number;
  start: number;
  end: number;
  total: number;
  previousHref: string | null;
  nextHref: string | null;
}) {
  return (
    <nav className="admin-pager" aria-label={label}>
      <p>{total === 0 ? "No rows" : `Showing ${start}–${end} of ${total}`}</p>
      <div>
        {previousHref ? <Link href={previousHref}>Previous</Link> : <span>Previous</span>}
        <span>Page {page} of {pages}</span>
        {nextHref ? <Link href={nextHref}>Next</Link> : <span>Next</span>}
      </div>
    </nav>
  );
}

export function ConfirmPost({
  fields,
  consequence,
  submitLabel,
  cancelHref,
}: {
  fields: Record<string, string>;
  consequence: string;
  submitLabel: string;
  cancelHref: string;
}) {
  return (
    <form action="/api/admin/control" method="post" className="admin-confirm">
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input type="hidden" name="confirm" value="yes" />
      <p>{consequence}</p>
      <div className="admin-confirm-actions">
        <button type="submit">{submitLabel}</button>
        <Link className="admin-quiet" href={cancelHref}>Cancel</Link>
      </div>
    </form>
  );
}
