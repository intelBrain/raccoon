import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { AdminEmpty, AdminFlash, AdminPager, SortLink, shortDate } from "@/components/admin-ui";
import { ADMIN_PAGE_SIZE, adminHref, auditMetadataSummary, endOfFilterDate, oneParam, pageWindow, parseFilterDate, parsePage, parseSortDir, safeFlash, sortToggle } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { LOG_CATEGORIES, LOG_PAGE_SIZE, categoryClause, describeAudit } from "@/lib/system-log";

export const dynamic = "force-dynamic";

const SORTS = ["createdAt", "action"] as const;

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const q = oneParam(query.q);
  const person = oneParam(query.person);
  const action = oneParam(query.action);
  const category = LOG_CATEGORIES.includes(oneParam(query.category) as typeof LOG_CATEGORIES[number]) ? oneParam(query.category) : "all";
  const from = oneParam(query.from);
  const to = oneParam(query.to);
  const sort = SORTS.includes(oneParam(query.sort) as typeof SORTS[number]) ? oneParam(query.sort) as typeof SORTS[number] : "createdAt";
  const dir = parseSortDir(query.dir);
  const createdAt = {
    ...(parseFilterDate(from) ? { gte: parseFilterDate(from) ?? undefined } : {}),
    ...(endOfFilterDate(to) ? { lt: endOfFilterDate(to) ?? undefined } : {}),
  };
  const narrowed = categoryClause(category);
  const parts: Prisma.AuditLogWhereInput[] = [
    ...(action ? [{ action: { contains: action } }] : []),
    ...(narrowed ? [narrowed] : []),
    ...(createdAt.gte || createdAt.lt ? [{ createdAt }] : []),
    ...(person ? [{ user: { OR: [{ name: { contains: person } }, { email: { contains: person } }] } }] : []),
    ...(q ? [{ OR: [
      { action: { contains: q } },
      { entity: { contains: q } },
      { entityId: { contains: q } },
      { ip: { contains: q } },
      { metadata: { contains: q } },
      { user: { name: { contains: q } } },
      { user: { email: { contains: q } } },
    ] }] : []),
  ];
  const where: Prisma.AuditLogWhereInput = parts.length ? { AND: parts } : {};
  const total = await prisma.auditLog.count({ where });
  const window = pageWindow(parsePage(query.page), total, LOG_PAGE_SIZE);
  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: { [sort]: dir },
    skip: window.skip,
    take: ADMIN_PAGE_SIZE,
    select: {
      id: true,
      action: true,
      entity: true,
      entityId: true,
      ip: true,
      metadata: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true, role: true } },
    },
  });
  const current = { q, person, action, category, from, to, sort, dir, page: String(window.page) };

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>System log</h1>
        <p>Every recorded action for each person, {LOG_PAGE_SIZE} rows a page. Passwords and payment secrets are not stored.</p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <form className="admin-filters" method="get">
        <label>Person<input name="person" defaultValue={person} placeholder="Name or email" /></label>
        <label>Search<input name="q" defaultValue={q} placeholder="Page or action" /></label>
        <label>Action code<input name="action" defaultValue={action} placeholder="auth.login" /></label>
        <label>
          Kind
          <select name="category" defaultValue={category}>
            {LOG_CATEGORIES.map((item) => <option key={item} value={item}>{item === "all" ? "Every action" : item}</option>)}
          </select>
        </label>
        <label>From<input type="date" name="from" defaultValue={from} /></label>
        <label>To<input type="date" name="to" defaultValue={to} /></label>
        <button type="submit">Apply</button>
        <Link href="/admin/audit">Clear</Link>
      </form>
      <div className="system-log-tools">
        <SortLink href={adminHref("/admin/audit", current, { sort: "createdAt", dir: sortToggle(sort, dir, "createdAt"), page: null })} label="When" active={sort === "createdAt"} dir={dir} />
        <SortLink href={adminHref("/admin/audit", current, { sort: "action", dir: sortToggle(sort, dir, "action"), page: null })} label="Action" active={sort === "action"} dir={dir} />
        <span>{total.toLocaleString()} recorded</span>
      </div>
      {rows.length === 0 ? <AdminEmpty>No actions match these filters.</AdminEmpty> : (
        <ol className="system-log">
          {rows.map((row) => {
            const described = describeAudit(row.action, row.metadata);
            const detail = auditMetadataSummary(row.metadata);
            return (
              <li key={row.id} className={`system-log-entry is-${described.category}`}>
                <time dateTime={row.createdAt.toISOString()}>{shortDate(row.createdAt)}</time>
                <div>
                  <p>
                    <strong>{described.sentence}</strong>
                    <span className="system-log-kind">{described.category}</span>
                  </p>
                  <p className="system-log-meta">
                    {row.user ? <Link href={`/admin/users/${row.user.id}`}>{row.user.name}</Link> : "System"}
                    {row.user?.email ? <span> · {row.user.email}</span> : null}
                    <span> · {row.entity}{row.entityId ? ` ${row.entityId}` : ""}</span>
                    {row.ip ? <span> · {row.ip}</span> : null}
                  </p>
                  <details className="system-log-code">
                    <summary>Record</summary>
                    <p>{row.action}{detail ? ` · ${detail}` : ""}</p>
                  </details>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <AdminPager
        label="System log pages"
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
