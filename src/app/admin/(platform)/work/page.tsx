import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { AdminEmpty, AdminFlash, AdminPager, SortLink, StatusPill, shortDate } from "@/components/admin-ui";
import { ADMIN_PAGE_SIZE, adminHref, endOfFilterDate, oneParam, pageWindow, parseFilterAmountMinor, parseFilterDate, parsePage, parseSortDir, safeFlash, sortToggle } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { formatProjectMoney, projectStatusLabel } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

const PROJECT_SORTS = ["title", "status", "budgetMinor", "createdAt"] as const;
const JOB_SORTS = ["title", "status", "salaryMin", "createdAt"] as const;

function projectTone(status: string): "good" | "pending" | "issue" | "neutral" {
  if (status === "completed") return "good";
  if (status === "cancelled") return "issue";
  if (status === "open" || status === "accepted" || status === "in_progress") return "pending";
  return "neutral";
}

export default async function AdminWorkPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const q = oneParam(query.q);
  const skill = oneParam(query.skill);
  const from = oneParam(query.from);
  const to = oneParam(query.to);
  const pStatus = oneParam(query.pStatus);
  const jStatus = oneParam(query.jStatus);
  const min = parseFilterAmountMinor(oneParam(query.min));
  const max = parseFilterAmountMinor(oneParam(query.max));
  const createdAt = {
    ...(parseFilterDate(from) ? { gte: parseFilterDate(from) ?? undefined } : {}),
    ...(endOfFilterDate(to) ? { lt: endOfFilterDate(to) ?? undefined } : {}),
  };
  const projectSort = PROJECT_SORTS.includes(oneParam(query.sort) as typeof PROJECT_SORTS[number]) ? oneParam(query.sort) as typeof PROJECT_SORTS[number] : "createdAt";
  const projectDir = parseSortDir(query.dir);
  const jobSort = JOB_SORTS.includes(oneParam(query.jsort) as typeof JOB_SORTS[number]) ? oneParam(query.jsort) as typeof JOB_SORTS[number] : "createdAt";
  const jobDir = parseSortDir(query.jdir);
  const amount = {
    ...(min !== null ? { gte: min } : {}),
    ...(max !== null ? { lte: max } : {}),
  };
  const projectWhere: Prisma.ProjectWhereInput = {
    ...(pStatus ? { status: pStatus } : {}),
    ...(createdAt.gte || createdAt.lt ? { createdAt } : {}),
    ...(amount.gte !== undefined || amount.lte !== undefined ? { budgetMinor: amount } : {}),
    ...(skill ? { skills: { contains: skill } } : {}),
    ...(q ? { OR: [{ title: { contains: q } }, { id: q }, { slug: { contains: q } }] } : {}),
  };
  const jobWhere: Prisma.JobWhereInput = {
    deletedAt: null,
    ...(jStatus ? { status: jStatus } : {}),
    ...(createdAt.gte || createdAt.lt ? { createdAt } : {}),
    ...(amount.gte !== undefined || amount.lte !== undefined ? { salaryMin: amount } : {}),
    ...(skill ? { skills: { contains: skill } } : {}),
    ...(q ? { OR: [{ title: { contains: q } }, { id: q }] } : {}),
  };
  const [openCount, completedCount, projectTotal, jobTotal] = await Promise.all([
    prisma.project.count({ where: { status: "open" } }),
    prisma.project.count({ where: { status: "completed" } }),
    prisma.project.count({ where: projectWhere }),
    prisma.job.count({ where: jobWhere }),
  ]);
  const projectWindow = pageWindow(parsePage(query.page), projectTotal);
  const jobWindow = pageWindow(parsePage(query.jpage), jobTotal);
  const [projects, jobs] = await Promise.all([
    prisma.project.findMany({
      where: projectWhere,
      orderBy: { [projectSort]: projectDir },
      skip: projectWindow.skip,
      take: ADMIN_PAGE_SIZE,
      select: {
        id: true, title: true, status: true, budgetMinor: true, currency: true, skills: true, createdAt: true,
        disputes: { where: { status: "open" }, select: { id: true }, take: 1 },
      },
    }),
    prisma.job.findMany({
      where: jobWhere,
      orderBy: { [jobSort]: jobDir },
      skip: jobWindow.skip,
      take: ADMIN_PAGE_SIZE,
      select: { id: true, title: true, slug: true, status: true, salaryMin: true, salaryMax: true, currency: true, skills: true, createdAt: true },
    }),
  ]);
  const current = {
    q, skill, from, to, pStatus, jStatus,
    min: oneParam(query.min), max: oneParam(query.max),
    sort: projectSort, dir: projectDir, page: String(projectWindow.page),
    jsort: jobSort, jdir: jobDir, jpage: String(jobWindow.page),
  };

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Work</h1>
        <p>Completed projects {completedCount.toLocaleString()} · Open projects {openCount.toLocaleString()}. Flagged means an open dispute.</p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <form className="admin-filters" method="get">
        <label>Search<input name="q" defaultValue={q} /></label>
        <label>Skill<input name="skill" defaultValue={skill} /></label>
        <label>Project status
          <select name="pStatus" defaultValue={pStatus}>
            <option value="">Any</option>
            {["open", "accepted", "in_progress", "completed", "cancelled"].map((status) => <option key={status} value={status}>{projectStatusLabel(status as "open")}</option>)}
          </select>
        </label>
        <label>Job status
          <select name="jStatus" defaultValue={jStatus}>
            <option value="">Any</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="draft">Draft</option>
          </select>
        </label>
        <label>From<input type="date" name="from" defaultValue={from} /></label>
        <label>To<input type="date" name="to" defaultValue={to} /></label>
        <label>Budget min<input name="min" defaultValue={oneParam(query.min)} inputMode="decimal" /></label>
        <label>Budget max<input name="max" defaultValue={oneParam(query.max)} inputMode="decimal" /></label>
        <button type="submit">Apply</button>
        <Link href="/admin/work">Clear</Link>
      </form>
      <section className="admin-panel">
        <h2>Projects</h2>
        {projects.length === 0 ? <AdminEmpty>No projects match these filters.</AdminEmpty> : (
          <table className="admin-table">
            <thead>
              <tr>
                <th><SortLink href={adminHref("/admin/work", current, { sort: "title", dir: sortToggle(projectSort, projectDir, "title"), page: null })} label="Title" active={projectSort === "title"} dir={projectDir} /></th>
                <th><SortLink href={adminHref("/admin/work", current, { sort: "status", dir: sortToggle(projectSort, projectDir, "status"), page: null })} label="Status" active={projectSort === "status"} dir={projectDir} /></th>
                <th><SortLink href={adminHref("/admin/work", current, { sort: "budgetMinor", dir: sortToggle(projectSort, projectDir, "budgetMinor"), page: null })} label="Budget" active={projectSort === "budgetMinor"} dir={projectDir} /></th>
                <th>Flag</th>
                <th><SortLink href={adminHref("/admin/work", current, { sort: "createdAt", dir: sortToggle(projectSort, projectDir, "createdAt"), page: null })} label="Opened" active={projectSort === "createdAt"} dir={projectDir} /></th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.id}>
                  <td><Link href={`/admin/work/projects/${project.id}`}>{project.title}</Link></td>
                  <td><StatusPill tone={projectTone(project.status)}>{project.status.replaceAll("_", " ")}</StatusPill></td>
                  <td>{formatProjectMoney(project.budgetMinor, project.currency)}</td>
                  <td>{project.disputes.length ? <StatusPill tone="issue">Flagged</StatusPill> : "—"}</td>
                  <td>{shortDate(project.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <AdminPager
          label="Project pages"
          page={projectWindow.page}
          pages={projectWindow.pages}
          start={projectWindow.start}
          end={projectWindow.end}
          total={projectTotal}
          previousHref={projectWindow.page > 1 ? adminHref("/admin/work", current, { page: String(projectWindow.page - 1) }) : null}
          nextHref={projectWindow.page < projectWindow.pages ? adminHref("/admin/work", current, { page: String(projectWindow.page + 1) }) : null}
        />
      </section>
      <section className="admin-panel">
        <h2>Jobs</h2>
        {jobs.length === 0 ? <AdminEmpty>No jobs match these filters.</AdminEmpty> : (
          <table className="admin-table">
            <thead>
              <tr>
                <th><SortLink href={adminHref("/admin/work", current, { jsort: "title", jdir: sortToggle(jobSort, jobDir, "title"), jpage: null })} label="Title" active={jobSort === "title"} dir={jobDir} /></th>
                <th><SortLink href={adminHref("/admin/work", current, { jsort: "status", jdir: sortToggle(jobSort, jobDir, "status"), jpage: null })} label="Status" active={jobSort === "status"} dir={jobDir} /></th>
                <th><SortLink href={adminHref("/admin/work", current, { jsort: "salaryMin", jdir: sortToggle(jobSort, jobDir, "salaryMin"), jpage: null })} label="Salary" active={jobSort === "salaryMin"} dir={jobDir} /></th>
                <th><SortLink href={adminHref("/admin/work", current, { jsort: "createdAt", jdir: sortToggle(jobSort, jobDir, "createdAt"), jpage: null })} label="Posted" active={jobSort === "createdAt"} dir={jobDir} /></th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td><Link href={`/jobs/${job.slug}`}>{job.title}</Link></td>
                  <td><StatusPill tone={job.status === "open" ? "good" : "neutral"}>{job.status}</StatusPill></td>
                  <td>{job.salaryMin ? formatProjectMoney(job.salaryMin, job.currency) : "—"}{job.salaryMax ? ` – ${formatProjectMoney(job.salaryMax, job.currency)}` : ""}</td>
                  <td>{shortDate(job.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <AdminPager
          label="Job pages"
          page={jobWindow.page}
          pages={jobWindow.pages}
          start={jobWindow.start}
          end={jobWindow.end}
          total={jobTotal}
          previousHref={jobWindow.page > 1 ? adminHref("/admin/work", current, { jpage: String(jobWindow.page - 1) }) : null}
          nextHref={jobWindow.page < jobWindow.pages ? adminHref("/admin/work", current, { jpage: String(jobWindow.page + 1) }) : null}
        />
      </section>
    </div>
  );
}
