import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminFlash } from "@/components/admin-ui";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { ResponseWindowField } from "@/components/response-window-field";
import { EXPERIENCE_LEVELS, JOB_CURRENCIES, JOB_TYPES, WORK_ARRANGEMENTS } from "@/lib/job-input";
import { ListingFrame, requireListingEditor } from "@/lib/listing-editor";
import { safeFlash } from "@/lib/admin-control";
import { isPlatformAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const JOB_STATUSES = ["open", "closed", "draft"] as const;

export default async function EditJobPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requireListingEditor();
  const { id } = await params;
  const query = await searchParams;
  const job = await prisma.job.findFirst({
    where: { id, deletedAt: null },
    include: { employer: { select: { name: true, employer: { select: { companyName: true } } } } },
  });
  if (!job) notFound();
  const skills = parseJson<string[]>(job.skills, []).join(", ");
  const benefits = parseJson<string[]>(job.benefits, []).join(", ");
  const body = (
    <div className="admin-page">
      <p className="fl-crumb">
        {isPlatformAdmin(user) ? null : <><Link href="/admin/departments/human-resources">Human Resources</Link> · </>}
        <Link href="/admin/listings">Jobs and projects</Link>
      </p>
      <header className="admin-page-head">
        <h1>Edit job</h1>
        <p>{job.employer.employer?.companyName || job.employer.name}. The public address stays the same. Fees already charged stay as they were.</p>
      </header>
      <AdminFlash notice={query.saved === "1" ? "Job saved." : undefined} error={safeFlash(query.error) || undefined} />
      <form className="admin-stack" method="post" action="/api/admin/listings/jobs">
        <input type="hidden" name="jobId" value={job.id} />
        <input type="hidden" name="sourceUrl" value={job.sourceUrl ?? ""} />
        <label>Title<input name="title" defaultValue={job.title} required minLength={2} maxLength={160} /></label>
        <label>Description<textarea name="descriptionMd" defaultValue={job.descriptionMd} required minLength={2} maxLength={20000} rows={8} /></label>
        <label>Location<input name="location" defaultValue={job.location} required minLength={2} maxLength={200} /></label>
        <label>
          Work arrangement
          <select name="remote" defaultValue={job.remote}>
            {WORK_ARRANGEMENTS.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>
          Role type
          <select name="jobType" defaultValue={job.jobType}>
            {JOB_TYPES.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>
          Experience
          <select name="experienceLevel" defaultValue={job.experienceLevel}>
            {EXPERIENCE_LEVELS.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <ResponseWindowField defaultValue={job.responseHours} />
        <label>Skills<input name="skills" defaultValue={skills} maxLength={4000} placeholder="Comma-separated" /></label>
        <label>Benefits<input name="benefits" defaultValue={benefits} maxLength={4000} placeholder="Comma-separated" /></label>
        <label>Lowest pay<input name="salaryMin" type="number" min={0} step={1} defaultValue={job.salaryMin ?? ""} /></label>
        <label>Highest pay<input name="salaryMax" type="number" min={0} step={1} defaultValue={job.salaryMax ?? ""} /></label>
        <label>
          Currency
          <select name="currency" defaultValue={job.currency}>
            {JOB_CURRENCIES.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={JOB_STATUSES.includes(job.status as (typeof JOB_STATUSES)[number]) ? job.status : "open"}>
            {JOB_STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="admin-check"><input name="openToFirstProject" type="checkbox" defaultChecked={job.openToFirstProject} /> Open to a first project</label>
        <button type="submit">Save job</button>
      </form>
    </div>
  );
  return <ListingFrame user={user}>{body}</ListingFrame>;
}
