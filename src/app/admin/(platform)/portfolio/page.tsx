import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { AdminEmpty, AdminFlash, AdminPager, SortLink, StatusPill, shortDate } from "@/components/admin-ui";
import { ADMIN_PAGE_SIZE, adminHref, endOfFilterDate, oneParam, pageWindow, parseFilterDate, parsePage, parseSortDir, safeFlash, sortToggle } from "@/lib/admin-control";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const SORTS = ["completedAt", "title", "createdAt"] as const;

export default async function AdminPortfolioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const q = oneParam(query.q);
  const revoked = oneParam(query.revoked);
  const from = oneParam(query.from);
  const to = oneParam(query.to);
  const sort = SORTS.includes(oneParam(query.sort) as typeof SORTS[number]) ? oneParam(query.sort) as typeof SORTS[number] : "completedAt";
  const dir = parseSortDir(query.dir);
  const completedAt = {
    ...(parseFilterDate(from) ? { gte: parseFilterDate(from) ?? undefined } : {}),
    ...(endOfFilterDate(to) ? { lt: endOfFilterDate(to) ?? undefined } : {}),
  };
  const where: Prisma.PortfolioItemWhereInput = {
    ...(revoked === "yes" ? { verificationRevoked: true } : revoked === "no" ? { verificationRevoked: false } : {}),
    ...(completedAt.gte || completedAt.lt ? { completedAt } : {}),
    ...(q ? { OR: [
      { title: { contains: q } },
      { id: q },
      { seeker: { name: { contains: q } } },
      { seeker: { email: { contains: q } } },
    ] } : {}),
  };
  const total = await prisma.portfolioItem.count({ where });
  const window = pageWindow(parsePage(query.page), total);
  const cards = await prisma.portfolioItem.findMany({
    where,
    orderBy: { [sort]: dir },
    skip: window.skip,
    take: ADMIN_PAGE_SIZE,
    select: {
      id: true, title: true, completedAt: true, verificationRevoked: true,
      seeker: { select: { id: true, name: true } },
    },
  });
  const current = { q, revoked, from, to, sort, dir, page: String(window.page) };

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Outcome cards</h1>
        <p>Revoking verification hides the card from the public site and removes it from skill counts. The row stays.</p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <form className="admin-filters" method="get">
        <label>Search<input name="q" defaultValue={q} placeholder="Title, talent, or id" /></label>
        <label>Verification
          <select name="revoked" defaultValue={revoked}>
            <option value="">Any</option>
            <option value="no">Public</option>
            <option value="yes">Revoked</option>
          </select>
        </label>
        <label>From<input type="date" name="from" defaultValue={from} /></label>
        <label>To<input type="date" name="to" defaultValue={to} /></label>
        <button type="submit">Apply</button>
        <Link href="/admin/portfolio">Clear</Link>
      </form>
      {cards.length === 0 ? <AdminEmpty>No outcome cards match these filters.</AdminEmpty> : (
        <table className="admin-table">
          <thead>
            <tr>
              <th><SortLink href={adminHref("/admin/portfolio", current, { sort: "title", dir: sortToggle(sort, dir, "title"), page: null })} label="Title" active={sort === "title"} dir={dir} /></th>
              <th>Talent</th>
              <th>Verification</th>
              <th><SortLink href={adminHref("/admin/portfolio", current, { sort: "completedAt", dir: sortToggle(sort, dir, "completedAt"), page: null })} label="Completed" active={sort === "completedAt"} dir={dir} /></th>
            </tr>
          </thead>
          <tbody>
            {cards.map((card) => (
              <tr key={card.id}>
                <td><Link href={`/admin/portfolio/${card.id}`}>{card.title}</Link></td>
                <td><Link href={`/admin/users/${card.seeker.id}`}>{card.seeker.name}</Link></td>
                <td>{card.verificationRevoked ? <StatusPill tone="issue">Revoked</StatusPill> : <StatusPill tone="good">Public</StatusPill>}</td>
                <td>{shortDate(card.completedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <AdminPager
        label="Outcome card pages"
        page={window.page}
        pages={window.pages}
        start={window.start}
        end={window.end}
        total={total}
        previousHref={window.page > 1 ? adminHref("/admin/portfolio", current, { page: String(window.page - 1) }) : null}
        nextHref={window.page < window.pages ? adminHref("/admin/portfolio", current, { page: String(window.page + 1) }) : null}
      />
    </div>
  );
}
