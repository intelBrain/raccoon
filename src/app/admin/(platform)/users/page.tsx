import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { AdminEmpty, AdminFlash, AdminPager, SortLink, StatusPill, shortDate } from "@/components/admin-ui";
import { ADMIN_PAGE_SIZE, adminHref, oneParam, pageWindow, parsePage, parseSortDir, safeFlash, sortToggle } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { endOfFilterDate, parseFilterDate } from "@/lib/admin-control";

export const dynamic = "force-dynamic";

const SORTS = ["name", "email", "createdAt", "status", "role"] as const;
type UserSort = (typeof SORTS)[number];

function roleLabel(role: string) {
  if (role === "seeker") return "Talent";
  if (role === "employer") return "Business";
  return role;
}

function tone(status: string): "good" | "pending" | "issue" | "neutral" {
  if (status === "active") return "good";
  if (status === "suspended") return "pending";
  if (status === "blocked") return "issue";
  return "neutral";
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const q = oneParam(query.q);
  const role = oneParam(query.role);
  const status = oneParam(query.status);
  const from = oneParam(query.from);
  const to = oneParam(query.to);
  const sort: UserSort = SORTS.includes(oneParam(query.sort) as UserSort) ? oneParam(query.sort) as UserSort : "createdAt";
  const dir = parseSortDir(query.dir);
  const requested = parsePage(query.page);
  const createdAt = {
    ...(parseFilterDate(from) ? { gte: parseFilterDate(from) ?? undefined } : {}),
    ...(endOfFilterDate(to) ? { lt: endOfFilterDate(to) ?? undefined } : {}),
  };
  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    role: role === "seeker" || role === "employer" ? role : { in: ["seeker", "employer"] },
    ...(status === "active" || status === "suspended" || status === "blocked" ? { status } : {}),
    ...(createdAt.gte || createdAt.lt ? { createdAt } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }, { id: q }] } : {}),
  };
  const total = await prisma.user.count({ where });
  const window = pageWindow(requested, total);
  const users = await prisma.user.findMany({
    where,
    orderBy: { [sort]: dir },
    skip: window.skip,
    take: ADMIN_PAGE_SIZE,
    select: { id: true, name: true, email: true, role: true, status: true, createdAt: true },
  });
  const current = { q, role, status, from, to, sort, dir, page: String(window.page) };
  const sortHref = (column: UserSort) => adminHref("/admin/users", current, { sort: column, dir: sortToggle(sort, dir, column), page: null });

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Users</h1>
        <p>Talent and business accounts. Search by name, email, or id.</p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <form className="admin-filters" method="get">
        <label>Search<input name="q" defaultValue={q} placeholder="Name, email, or id" /></label>
        <label>Role
          <select name="role" defaultValue={role === "seeker" || role === "employer" ? role : ""}>
            <option value="">Talent and business</option>
            <option value="seeker">Talent</option>
            <option value="employer">Business</option>
          </select>
        </label>
        <label>Status
          <select name="status" defaultValue={status}>
            <option value="">Any</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="blocked">Blocked</option>
          </select>
        </label>
        <label>Joined from<input type="date" name="from" defaultValue={from} /></label>
        <label>Joined to<input type="date" name="to" defaultValue={to} /></label>
        <button type="submit">Apply</button>
        <Link href="/admin/users">Clear</Link>
      </form>
      {users.length === 0 ? <AdminEmpty>No accounts match these filters.</AdminEmpty> : (
        <table className="admin-table">
          <thead>
            <tr>
              <th><SortLink href={sortHref("name")} label="Name" active={sort === "name"} dir={dir} /></th>
              <th><SortLink href={sortHref("email")} label="Email" active={sort === "email"} dir={dir} /></th>
              <th><SortLink href={sortHref("role")} label="Role" active={sort === "role"} dir={dir} /></th>
              <th><SortLink href={sortHref("status")} label="Status" active={sort === "status"} dir={dir} /></th>
              <th><SortLink href={sortHref("createdAt")} label="Joined" active={sort === "createdAt"} dir={dir} /></th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td><Link href={`/admin/users/${user.id}`}>{user.name}</Link></td>
                <td>{user.email}</td>
                <td>{roleLabel(user.role)}</td>
                <td><StatusPill tone={tone(user.status)}>{user.status}</StatusPill></td>
                <td>{shortDate(user.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <AdminPager
        label="User pages"
        page={window.page}
        pages={window.pages}
        start={window.start}
        end={window.end}
        total={total}
        previousHref={window.page > 1 ? adminHref("/admin/users", current, { page: String(window.page - 1) }) : null}
        nextHref={window.page < window.pages ? adminHref("/admin/users", current, { page: String(window.page + 1) }) : null}
      />
    </div>
  );
}
