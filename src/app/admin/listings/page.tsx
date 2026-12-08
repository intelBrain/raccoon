import Link from "next/link";
import { AdminEmpty, AdminPager, AdminTable, StatusPill, shortDate } from "@/components/admin-ui";
import { isPlatformAdmin } from "@/lib/auth";
import { ADMIN_PAGE_SIZE, adminHref, oneParam, pageWindow, parsePage } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { ListingFrame, requireListingEditor } from "@/lib/listing-editor";
import { formatProjectMoney } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

function jobPay(job: { salaryMin: number | null; salaryMax: number | null; currency: string }) {
  if (job.salaryMin == null && job.salaryMax == null) return "—";
  const min = job.salaryMin == null ? "" : job.salaryMin.toLocaleString();
  const max = job.salaryMax == null ? "" : job.salaryMax.toLocaleString();
  if (min && max && min !== max) return `${job.currency} ${min}–${max}`;
  return `${job.currency} ${min || max}`;
}

export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireListingEditor();
  const query = await searchParams;
  const q = oneParam(query.q).slice(0, 120);
  const titleFilter = q ? { contains: q } : undefined;
  const [projectTotal, jobTotal] = await Promise.all([
    prisma.project.count({ where: { title: titleFilter } }),
    prisma.job.count({ where: { deletedAt: null, title: titleFilter } }),
  ]);
  const projectWindow = pageWindow(parsePage(query.ppage), projectTotal, ADMIN_PAGE_SIZE);
  const jobWindow = pageWindow(parsePage(query.jpage), jobTotal, ADMIN_PAGE_SIZE);
  const [projects, jobs] = await Promise.all([
    prisma.project.findMany({
      where: { title: titleFilter },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: projectWindow.skip,
      take: ADMIN_PAGE_SIZE,
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        budgetMinor: true,
        currency: true,
        createdAt: true,
        employer: { select: { employer: { select: { companyName: true } }, name: true } },
      },
    }),
    prisma.job.findMany({
      where: { deletedAt: null, title: titleFilter },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: jobWindow.skip,
      take: ADMIN_PAGE_SIZE,
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        salaryMin: true,
        salaryMax: true,
        currency: true,
        createdAt: true,
        employer: { select: { employer: { select: { companyName: true } }, name: true } },
      },
    }),
  ]);
  const current = {
    q: q || undefined,
    jpage: jobWindow.page > 1 ? String(jobWindow.page) : undefined,
    ppage: projectWindow.page > 1 ? String(projectWindow.page) : undefined,
  };
  const body = (
    <div className="admin-page">
      {isPlatformAdmin(user) ? null : (
        <p className="fl-crumb"><Link href="/admin/departments/human-resources">Human Resources</Link></p>
      )}
      <header className="admin-page-head">
        <h1>Jobs and projects</h1>
        <p>Every posting on the platform. Open a row to edit the listing. Payments already collected stay as they were charged.</p>
      </header>
      <form className="admin-filters" action="/admin/listings" method="get">
        <label>
          Title
          <input name="q" defaultValue={q} maxLength={120} placeholder="Search titles" />
        </label>
        <button type="submit">Search</button>
      </form>
      <section className="admin-panel">
        <h2>Projects <span className="admin-count">{projectTotal.toLocaleString()}</span></h2>
        {projects.length === 0 ? <AdminEmpty>No projects are posted.</AdminEmpty> : (
          <AdminTable>
            <thead>
              <tr><th>Title</th><th>Business</th><th>Status</th><th>Budget</th><th>Posted</th><th>Edit</th></tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.id}>
                  <td><Link href={`/projects/${project.slug}`}>{project.title}</Link></td>
                  <td>{project.employer.employer?.companyName || project.employer.name}</td>
                  <td><StatusPill tone={project.status === "cancelled" ? "issue" : project.status === "completed" ? "good" : "pending"}>{project.status.replaceAll("_", " ")}</StatusPill></td>
                  <td>{formatProjectMoney(project.budgetMinor, project.currency)}</td>
                  <td>{shortDate(project.createdAt)}</td>
                  <td><Link className="admin-action-button" href={`/admin/listings/projects/${project.id}`}>Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        )}
        <AdminPager
          label="Project pages"
          page={projectWindow.page}
          pages={projectWindow.pages}
          start={projectWindow.start}
          end={projectWindow.end}
          total={projectTotal}
          previousHref={projectWindow.page > 1 ? adminHref("/admin/listings", current, { ppage: String(projectWindow.page - 1) }) : null}
          nextHref={projectWindow.page < projectWindow.pages ? adminHref("/admin/listings", current, { ppage: String(projectWindow.page + 1) }) : null}
        />
      </section>
      <section className="admin-panel">
        <h2>Jobs <span className="admin-count">{jobTotal.toLocaleString()}</span></h2>
        {jobs.length === 0 ? <AdminEmpty>No jobs are posted.</AdminEmpty> : (
          <AdminTable>
            <thead>
              <tr><th>Title</th><th>Business</th><th>Status</th><th>Pay</th><th>Posted</th><th>Edit</th></tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td><Link href={`/jobs/${job.slug}`}>{job.title}</Link></td>
                  <td>{job.employer.employer?.companyName || job.employer.name}</td>
                  <td><StatusPill tone={job.status === "open" ? "good" : "neutral"}>{job.status}</StatusPill></td>
                  <td>{jobPay(job)}</td>
                  <td>{shortDate(job.createdAt)}</td>
                  <td><Link className="admin-action-button" href={`/admin/listings/jobs/${job.id}`}>Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        )}
        <AdminPager
          label="Job pages"
          page={jobWindow.page}
          pages={jobWindow.pages}
          start={jobWindow.start}
          end={jobWindow.end}
          total={jobTotal}
          previousHref={jobWindow.page > 1 ? adminHref("/admin/listings", current, { jpage: String(jobWindow.page - 1) }) : null}
          nextHref={jobWindow.page < jobWindow.pages ? adminHref("/admin/listings", current, { jpage: String(jobWindow.page + 1) }) : null}
        />
      </section>
    </div>
  );
  return <ListingFrame user={user}>{body}</ListingFrame>;
}
