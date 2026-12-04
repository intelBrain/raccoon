import { redirect } from "next/navigation";
import { Button, Card } from "@/components/ui";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { platformPeriods } from "@/lib/platform-analytics";
import { LocalizedTimestamp } from "@/components/localized-timestamp";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;
const RECORD_TYPES = ["users", "active-users", "open-jobs", "top-jobs", "applications"] as const;
type RecordType = (typeof RECORD_TYPES)[number];
type RecordRow = {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  detail: string;
  date: Date;
  href?: string;
};

const TITLES: Record<RecordType, string> = {
  users: "All users",
  "active-users": "Users active in the last 30 days",
  "open-jobs": "Open jobs",
  "top-jobs": "Jobs by views",
  applications: "All applications",
};

export default async function AdminRecordsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; q?: string; page?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!isPlatformAdmin(user)) redirect(user.role === "admin" ? "/admin/departments" : "/");

  const query = await searchParams;
  const type: RecordType = RECORD_TYPES.includes(query.type as RecordType)
    ? query.type as RecordType
    : "users";
  const search = (query.q ?? "").trim().slice(0, 120);
  const requestedPage = Number(query.page ?? "1");
  const safeRequestedPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  let page = 1;
  let skip = 0;
  const userSearch = search
    ? { OR: [{ name: { contains: search } }, { email: { contains: search } }] }
    : {};
  const jobSearch = search
    ? { OR: [{ title: { contains: search } }, { location: { contains: search } }] }
    : {};

  let total = 0;
  let rows: RecordRow[] = [];
  const { end, activeSince } = platformPeriods(new Date());
  const createdAt = { lte: end };

  if (type === "users" || type === "active-users") {
    const where = {
      createdAt,
      deletedAt: null,
      ...userSearch,
      ...(type === "active-users" ? { lastLoginAt: { gte: activeSince, lte: end } } : {}),
    };
    total = await prisma.user.count({ where });
    page = Math.min(safeRequestedPage, Math.max(1, Math.ceil(total / PAGE_SIZE)));
    skip = (page - 1) * PAGE_SIZE;
    rows = (await prisma.user.findMany({
        where,
        select: { id: true, name: true, email: true, role: true, status: true, department: true, createdAt: true, lastLoginAt: true },
        orderBy: type === "active-users"
          ? [{ lastLoginAt: "desc" }, { createdAt: "desc" }]
          : { createdAt: "desc" },
        skip,
        take: PAGE_SIZE,
      })).map((item) => ({
        id: item.id,
        title: item.name,
        subtitle: `${item.email} · ${item.role}${item.department ? ` · ${item.department}` : ""}`,
        status: item.status,
        detail: item.role,
        date: type === "active-users" ? item.lastLoginAt ?? item.createdAt : item.createdAt,
      }));
  } else if (type === "open-jobs" || type === "top-jobs") {
    const where = {
      createdAt,
      deletedAt: null,
      ...(type === "open-jobs" ? { status: "open" } : {}),
      ...jobSearch,
    };
    total = await prisma.job.count({ where });
    page = Math.min(safeRequestedPage, Math.max(1, Math.ceil(total / PAGE_SIZE)));
    skip = (page - 1) * PAGE_SIZE;
    rows = (await prisma.job.findMany({
        where,
        select: {
          id: true,
          title: true,
          slug: true,
          status: true,
          location: true,
          views: true,
          createdAt: true,
          employer: { select: { name: true, email: true } },
        },
        orderBy: type === "top-jobs" ? [{ views: "desc" }, { createdAt: "desc" }] : { createdAt: "desc" },
        skip,
        take: PAGE_SIZE,
      })).map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: `${item.employer.name} · ${item.employer.email} · ${item.location}`,
        status: item.status,
        detail: `${item.views.toLocaleString()} views`,
        date: item.createdAt,
        href: `/jobs/${item.slug}`,
      }));
  } else {
    const where = {
      createdAt,
      job: { deletedAt: null },
      seeker: { deletedAt: null },
      ...(search
        ? {
            OR: [
              { job: { title: { contains: search } } },
              { seeker: { name: { contains: search } } },
              { seeker: { email: { contains: search } } },
            ],
          }
        : {}),
    };
    total = await prisma.application.count({ where });
    page = Math.min(safeRequestedPage, Math.max(1, Math.ceil(total / PAGE_SIZE)));
    skip = (page - 1) * PAGE_SIZE;
    rows = (await prisma.application.findMany({
        where,
        select: {
          id: true,
          stage: true,
          createdAt: true,
          job: { select: { title: true, slug: true } },
          seeker: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: PAGE_SIZE,
      })).map((item) => ({
        id: item.id,
        title: item.job.title,
        subtitle: `${item.seeker.name} · ${item.seeker.email}`,
        status: item.stage,
        detail: "Application",
        date: item.createdAt,
        href: `/jobs/${item.job.slug}`,
      }));
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const previous = page > 1 ? page - 1 : null;
  const next = page < pageCount ? page + 1 : null;
  const paginationHref = (target: number) =>
    `/admin/records?type=${type}&q=${encodeURIComponent(search)}&page=${target}`;

  return (
    <main className="admin-dashboard mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow-label">Raccoon · Operations</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{TITLES[type]}</h1>
          <p className="mt-2 text-sm text-slate-500">{total.toLocaleString()} records · page {page} of {pageCount}</p>
        </div>
        <Button href="/admin" variant="ghost">Back to overview</Button>
      </header>

      <Card>
        <form className="flex flex-col gap-3 sm:flex-row" action="/admin/records" method="get">
          <input type="hidden" name="type" value={type} />
          <label className="sr-only" htmlFor="admin-record-search">Search records</label>
          <input
            id="admin-record-search"
            className="theme-input min-h-11 min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm"
            type="search"
            name="q"
            defaultValue={search}
            placeholder={type === "applications" ? "Search job, seeker, or email" : "Search by name, email, job, or location"}
          />
          <Button type="submit">Search</Button>
        </form>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-3 pr-4">Record</th>
                <th className="pr-4">Status</th>
                <th className="pr-4">Details</th>
                <th className="text-right">{type === "active-users" ? "Last login" : "Created"}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="py-3 pr-4">
                    {row.href ? <a className="font-semibold text-sky-700 hover:underline" href={row.href}>{row.title}</a> : <span className="font-semibold">{row.title}</span>}
                    <span className="mt-1 block text-xs text-slate-500">{row.subtitle}</span>
                  </td>
                  <td className="pr-4 capitalize">{row.status.replaceAll("_", " ")}</td>
                  <td className="pr-4 text-slate-500">{row.detail}</td>
                  <td className="whitespace-nowrap text-right text-xs text-slate-500">
                    <LocalizedTimestamp dateTime={row.date.toISOString()} className="timestamp" />
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr><td colSpan={4} className="py-10 text-center text-slate-500">No matching records found.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <nav className="mt-5 flex items-center justify-between border-t border-slate-200/70 pt-4" aria-label="Record pages">
          <span className="text-xs text-slate-500">Showing {rows.length ? skip + 1 : 0}–{skip + rows.length} of {total}</span>
          <div className="flex gap-2">
            {previous ? <Button href={paginationHref(previous)} variant="ghost">Previous</Button> : null}
            {next ? <Button href={paginationHref(next)} variant="ghost">Next</Button> : null}
          </div>
        </nav>
      </Card>
    </main>
  );
}
