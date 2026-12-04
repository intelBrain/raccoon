import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { AdminEmpty, AdminFlash, AdminPager, SortLink, shortDate } from "@/components/admin-ui";
import { ADMIN_PAGE_SIZE, adminHref, auditMetadataSummary, endOfFilterDate, oneParam, pageWindow, parseFilterDate, parsePage, parseSortDir, safeFlash, sortToggle } from "@/lib/admin-control";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const SORTS = ["createdAt", "action"] as const;

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const q = oneParam(query.q);
  const action = oneParam(query.action);
  const from = oneParam(query.from);
  const to = oneParam(query.to);
  const sort = SORTS.includes(oneParam(query.sort) as typeof SORTS[number]) ? oneParam(query.sort) as typeof SORTS[number] : "createdAt";
  const dir = parseSortDir(query.dir);
  const createdAt = {
    ...(parseFilterDate(from) ? { gte: parseFilterDate(from) ?? undefined } : {}),
    ...(endOfFilterDate(to) ? { lt: endOfFilterDate(to) ?? undefined } : {}),
  };
  const where: Prisma.AuditLogWhereInput = {
    ...(action ? { action: { contains: action } } : {}),
    ...(createdAt.gte || createdAt.lt ? { createdAt } : {}),
    ...(q ? { OR: [
      { action: { contains: q } },
      { entity: { contains: q } },
      { entityId: { contains: q } },
      { user: { name: { contains: q } } },
      { user: { email: { contains: q } } },
    ] } : {}),
  };
  const total = await prisma.auditLog.count({ where });
  const window = pageWindow(parsePage(query.page), total);
  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: { [sort]: dir },
    skip: window.skip,
    take: ADMIN_PAGE_SIZE,
    select: { id: true, action: true, entity: true, entityId: true, metadata: true, createdAt: true, user: { select: { id: true, name: true } } },
  });
  const current = { q, action, from, to, sort, dir, page: String(window.page) };

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Audit log</h1>
        <p>Who did what, when, and to which record. Passwords, payment secrets, and file contents are not stored here.</p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <form className="admin-filters" method="get">
        <label>Search<input name="q" defaultValue={q} placeholder="Person, action, or target" /></label>
        <label>Action<input name="action" defaultValue={action} placeholder="admin.escrow.release" /></label>
        <label>From<input type="date" name="from" defaultValue={from} /></label>
        <label>To<input type="date" name="to" defaultValue={to} /></label>
        <button type="submit">Apply</button>
        <Link href="/admin/audit">Clear</Link>
      </form>
      {rows.length === 0 ? <AdminEmpty>No audit entries match these filters.</AdminEmpty> : (
        <table className="admin-table">
          <thead>
            <tr>
              <th><SortLink href={adminHref("/admin/audit", current, { sort: "createdAt", dir: sortToggle(sort, dir, "createdAt"), page: null })} label="When" active={sort === "createdAt"} dir={dir} /></th>
              <th>Who</th>
              <th><SortLink href={adminHref("/admin/audit", current, { sort: "action", dir: sortToggle(sort, dir, "action"), page: null })} label="What" active={sort === "action"} dir={dir} /></th>
              <th>Target</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{shortDate(row.createdAt)}</td>
                <td>{row.user ? <Link href={`/admin/users/${row.user.id}`}>{row.user.name}</Link> : "System"}</td>
                <td>{row.action}</td>
                <td>{row.entity}{row.entityId ? ` ${row.entityId}` : ""}</td>
                <td>{auditMetadataSummary(row.metadata)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <AdminPager
        label="Audit pages"
        page={window.page}
        pages={window.pages}
        start={window.start}
        end={window.end}
        total={total}
        previousHref={window.page > 1 ? adminHref("/admin/audit", current, { page: String(window.page - 1) }) : null}
        nextHref={window.page < window.pages ? adminHref("/admin/audit", current, { page: String(window.page + 1) }) : null}
      />
    </div>
  );
}
