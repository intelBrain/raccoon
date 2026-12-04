import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { AdminEmpty, AdminFlash, AdminPager, SortLink, StatusPill, shortDate } from "@/components/admin-ui";
import { ADMIN_PAGE_SIZE, adminHref, endOfFilterDate, oneParam, pageWindow, parseFilterDate, parsePage, parseSortDir, safeFlash, sortToggle } from "@/lib/admin-control";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const SORTS = ["createdAt", "status"] as const;

export default async function AdminDisputesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const q = oneParam(query.q);
  const status = oneParam(query.status);
  const from = oneParam(query.from);
  const to = oneParam(query.to);
  const sort = SORTS.includes(oneParam(query.sort) as typeof SORTS[number]) ? oneParam(query.sort) as typeof SORTS[number] : "createdAt";
  const dir = parseSortDir(query.dir);
  const createdAt = {
    ...(parseFilterDate(from) ? { gte: parseFilterDate(from) ?? undefined } : {}),
    ...(endOfFilterDate(to) ? { lt: endOfFilterDate(to) ?? undefined } : {}),
  };
  const where: Prisma.DisputeWhereInput = {
    ...(status === "open" || status === "resolved" ? { status } : {}),
    ...(createdAt.gte || createdAt.lt ? { createdAt } : {}),
    ...(q ? { OR: [{ reason: { contains: q } }, { id: q }, { project: { title: { contains: q } } }] } : {}),
  };
  const total = await prisma.dispute.count({ where });
  const window = pageWindow(parsePage(query.page), total);
  const rows = await prisma.dispute.findMany({
    where,
    orderBy: { [sort]: dir },
    skip: window.skip,
    take: ADMIN_PAGE_SIZE,
    select: {
      id: true, reason: true, status: true, resolution: true, createdAt: true,
      project: { select: { title: true } },
      openedBy: { select: { name: true } },
    },
  });
  const current = { q, status, from, to, sort, dir, page: String(window.page) };

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Disputes</h1>
        <p>Opened from a project workspace. Resolve with release, refund, a partial amount, or close.</p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <form className="admin-filters" method="get">
        <label>Search<input name="q" defaultValue={q} placeholder="Project, reason, or id" /></label>
        <label>Status
          <select name="status" defaultValue={status}>
            <option value="">Any</option>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
          </select>
        </label>
        <label>From<input type="date" name="from" defaultValue={from} /></label>
        <label>To<input type="date" name="to" defaultValue={to} /></label>
        <button type="submit">Apply</button>
        <Link href="/admin/disputes">Clear</Link>
      </form>
      {rows.length === 0 ? <AdminEmpty>No disputes match these filters.</AdminEmpty> : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>Project</th>
              <th>Opened by</th>
              <th>Reason</th>
              <th><SortLink href={adminHref("/admin/disputes", current, { sort: "status", dir: sortToggle(sort, dir, "status"), page: null })} label="Status" active={sort === "status"} dir={dir} /></th>
              <th><SortLink href={adminHref("/admin/disputes", current, { sort: "createdAt", dir: sortToggle(sort, dir, "createdAt"), page: null })} label="When" active={sort === "createdAt"} dir={dir} /></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><Link href={`/admin/disputes/${row.id}`}>{row.project.title}</Link></td>
                <td>{row.openedBy.name}</td>
                <td>{row.reason}</td>
                <td><StatusPill tone={row.status === "open" ? "pending" : "good"}>{row.status}{row.resolution ? ` · ${row.resolution}` : ""}</StatusPill></td>
                <td>{shortDate(row.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <AdminPager
        label="Dispute pages"
        page={window.page}
        pages={window.pages}
        start={window.start}
        end={window.end}
        total={total}
        previousHref={window.page > 1 ? adminHref("/admin/disputes", current, { page: String(window.page - 1) }) : null}
        nextHref={window.page < window.pages ? adminHref("/admin/disputes", current, { page: String(window.page + 1) }) : null}
      />
    </div>
  );
}
