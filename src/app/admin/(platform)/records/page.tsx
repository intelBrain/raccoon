import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminEmpty, AdminTable, StatusPill } from "@/components/admin-ui";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { platformPeriods } from "@/lib/platform-analytics";
import { LocalizedTimestamp } from "@/components/localized-timestamp";

function recordTone(status: string): "good" | "pending" | "issue" | "neutral" {
  if (["active", "open", "completed", "hired", "succeeded"].includes(status)) return "good";
  if (["suspended", "pending", "in_progress", "review", "interview"].includes(status)) return "pending";
  if (["blocked", "failed", "cancelled", "rejected", "closed"].includes(status)) return "issue";
  return "neutral";
}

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
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>{TITLES[type]}</h1>
        <p>{total.toLocaleString()} records · page {page} of {pageCount}</p>
      </header>
      <form className="admin-filters" action="/admin/records" method="get">
        <label>List
          <select name="type" defaultValue={type}>
            {RECORD_TYPES.map((item) => <option key={item} value={item}>{TITLES[item]}</option>)}
          </select>
        </label>
        <label htmlFor="admin-record-search">Search
          <input
            id="admin-record-search"
            type="search"
            name="q"
            defaultValue={search}
            placeholder={type === "applications" ? "Job, talent, or email" : "Name, email, job, or location"}
          />
        </label>
        <button type="submit">Search</button>
      </form>
      {rows.length === 0 ? <AdminEmpty>No matching records.</AdminEmpty> : (
        <AdminTable>
          <thead>
            <tr>
              <th>Record</th>
              <th>Status</th>
              <th>Details</th>
              <th>{type === "active-users" ? "Last login" : "Created"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  {row.href ? <a href={row.href}>{row.title}</a> : row.title}
                  <span className="admin-note">{row.subtitle}</span>
                </td>
                <td><StatusPill tone={recordTone(row.status)}>{row.status.replaceAll("_", " ")}</StatusPill></td>
                <td>{row.detail}</td>
                <td><LocalizedTimestamp dateTime={row.date.toISOString()} className="timestamp" /></td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
      )}
      <nav className="admin-pager" aria-label="Record pages">
        <p>Showing {rows.length ? skip + 1 : 0}–{skip + rows.length} of {total}</p>
        <div>
          {previous ? <Link href={paginationHref(previous)}>Previous</Link> : <span>Previous</span>}
          <span>Page {page} of {pageCount}</span>
          {next ? <Link href={paginationHref(next)}>Next</Link> : <span>Next</span>}
        </div>
      </nav>
    </div>
  );
}
