import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminFlash } from "@/components/admin-ui";
import { ResponseWindowField } from "@/components/response-window-field";
import { isPlatformAdmin } from "@/lib/auth";
import { safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { JOB_CURRENCIES } from "@/lib/job-input";
import { ListingFrame, requireListingEditor } from "@/lib/listing-editor";
import { formatProjectMoney } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

function major(minor: number) {
  return (minor / 100).toFixed(2);
}

function payIsOpen(escrow: { status: string; depositMinor: number | null } | null) {
  if (!escrow) return true;
  if (escrow.depositMinor && escrow.depositMinor > 0) return false;
  return escrow.status === "awaiting_payment" || escrow.status === "failed";
}

export default async function EditProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requireListingEditor();
  const { id } = await params;
  const query = await searchParams;
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      escrow: { select: { status: true, depositMinor: true, amountMinor: true, currency: true } },
      employer: { select: { name: true, employer: { select: { companyName: true } } } },
    },
  });
  if (!project) notFound();
  const openPay = payIsOpen(project.escrow);
  const skills = parseJson<string[]>(project.skills, []).join(", ");
  const deadline = project.deadlineAt ? project.deadlineAt.toISOString().slice(0, 16) : "";
  const body = (
    <div className="admin-page">
      <p className="fl-crumb">
        {isPlatformAdmin(user) ? null : <><Link href="/admin/departments/human-resources">Human Resources</Link> · </>}
        <Link href="/admin/listings">Jobs and projects</Link>
      </p>
      <header className="admin-page-head">
        <h1>Edit project</h1>
        <p>{project.employer.employer?.companyName || project.employer.name}. The public address stays the same. Fees already charged stay as they were.</p>
      </header>
      <AdminFlash notice={query.saved === "1" ? "Project saved." : undefined} error={safeFlash(query.error) || undefined} />
      <form className="admin-stack" method="post" action="/api/admin/listings/projects">
        <input type="hidden" name="projectId" value={project.id} />
        <label>Title<input name="title" defaultValue={project.title} required minLength={4} maxLength={80} /></label>
        <label>Deliverables<textarea name="deliverables" defaultValue={project.deliverables} required minLength={2} maxLength={2000} rows={8} /></label>
        <label>Skills<input name="skills" defaultValue={skills} required maxLength={1000} placeholder="Comma-separated" /></label>
        <label>Timeline<input name="timeline" defaultValue={project.timeline} required minLength={2} maxLength={80} /></label>
        <ResponseWindowField defaultValue={project.responseHours} />
        {openPay ? (
          <>
            <label>Lowest pay<input name="budgetMin" inputMode="decimal" defaultValue={major(project.budgetMinMinor ?? project.budgetMinor)} required /></label>
            <label>Highest pay<input name="budgetMax" inputMode="decimal" defaultValue={major(project.budgetMaxMinor ?? project.budgetMinor)} required /></label>
            <label>
              Currency
              <select name="currency" defaultValue={project.currency}>
                {JOB_CURRENCIES.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          </>
        ) : (
          <p>Pay stays at {formatProjectMoney(project.escrow?.amountMinor ?? project.budgetMinor, project.escrow?.currency ?? project.currency)} because funds are already recorded.</p>
        )}
        <label>Deadline (UTC)<input name="deadlineAt" type="datetime-local" defaultValue={deadline} /></label>
        <label>
          Team size
          <select name="teamSize" defaultValue={String(project.teamSize)}>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="4">4</option>
          </select>
        </label>
        <label>
          Payment split
          <select name="paymentSplit" defaultValue={project.paymentSplit}>
            <option value="leader">Leader</option>
            <option value="equal">Equal</option>
          </select>
        </label>
        <label>
          Experience
          <select name="experienceFit" defaultValue={project.experienceFit}>
            <option value="any">Any</option>
            <option value="first-project">First project</option>
          </select>
        </label>
        <label className="admin-check"><input name="showTeamNames" type="checkbox" value="yes" defaultChecked={project.showTeamNames} /> Show team names</label>
        <button type="submit">Save project</button>
      </form>
    </div>
  );
  return <ListingFrame user={user}>{body}</ListingFrame>;
}
