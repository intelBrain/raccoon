"use client";

import { useState, type FormEvent } from "react";
import { DeadlineField } from "@/components/deadline-field";
import { ResponseWindowField } from "@/components/response-window-field";
import type { DepartmentId } from "@/lib/department-types";

type Employer = { id: string; name: string; email: string; companyName: string };

export function DepartmentActions({
  department,
  employers = [],
}: {
  department: DepartmentId;
  employers?: Employer[];
}) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [listing, setListing] = useState<"job" | "project">("job");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const target = event.currentTarget;
    const form = new FormData(target);
    const postingProject = department !== "legal" && listing === "project";
    form.set("action", department === "legal" ? "legal-record" : postingProject ? "create-project" : "create-job");
    try {
      const response = await fetch(`/api/admin/departments/${department}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form.entries())),
        cache: "no-store",
      });
      const result = await response.json() as { error?: string; created?: boolean };
      if (!response.ok || !result.created) throw new Error(result.error || "Could not save this record.");
      target.reset();
      setMessage(department === "legal" ? "Legal work record saved." : postingProject ? "Project posted for the selected business. Talent can quote inside the pay range." : "Job posted for the selected business.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not save this record.");
    } finally {
      setBusy(false);
    }
  }

  if (department === "legal") {
    return (
      <section className="surface-card rounded-2xl p-5">
        <h2 className="font-semibold">Record legal work</h2>
        <p className="mt-1 text-sm text-slate-500">Log policy formulation, compliance reviews, and other legal work. Entries are visible to Legal and platform administrators.</p>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <label className="text-sm"><span className="text-slate-500">Title</span><input name="title" required maxLength={200} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" /></label>
          <label className="text-sm"><span className="text-slate-500">Category</span><select name="category" className="theme-input mt-1 w-full rounded-xl border px-3 py-2"><option value="compliance">Compliance</option><option value="policy">Policy formulation</option><option value="contract">Contract</option><option value="litigation">Litigation</option><option value="other">Other</option></select></label>
          <label className="text-sm"><span className="text-slate-500">Status</span><select name="status" className="theme-input mt-1 w-full rounded-xl border px-3 py-2"><option value="open">Open</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></label>
          <label className="text-sm sm:col-span-2"><span className="text-slate-500">Notes / summary</span><textarea name="summary" required minLength={10} maxLength={10000} rows={4} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" /></label>
          <div className="sm:col-span-2"><button disabled={busy} className="button-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60">{busy ? "Saving…" : "Save legal record"}</button></div>
        </form>
        <ActionFeedback message={message} error={error} />
      </section>
    );
  }

  if (department !== "human-resources") return null;

  return (
      <section id="post-work" className="surface-card rounded-2xl p-5">
        <h2 className="font-semibold">Post work for a business</h2>
        <p className="mt-1 text-sm text-slate-500">The business owns the listing.</p>
      <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <label className="text-sm sm:col-span-2">
          <span className="text-slate-500">Business</span>
          <select name="employerId" required className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
            <option value="">Choose a business</option>
            {employers.map((employer) => <option key={employer.id} value={employer.id}>{employer.companyName} · {employer.name} · {employer.email}</option>)}
          </select>
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="text-slate-500">What to post</span>
          <select name="listing" value={listing} onChange={(event) => setListing(event.target.value === "project" ? "project" : "job")} className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
            <option value="job">Job</option>
            <option value="project">Project</option>
          </select>
        </label>
        {listing === "project" ? (
          <>
            <label className="text-sm sm:col-span-2">
              <span className="text-slate-500">Project title</span>
              <input name="title" required minLength={4} maxLength={80} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="text-slate-500">Deliverables</span>
              <textarea name="deliverables" required minLength={20} maxLength={2000} rows={5} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="text-slate-500">Skills (comma separated)</span>
              <input name="skills" required maxLength={800} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="text-slate-500">Timeline</span>
              <input name="timeline" required minLength={2} maxLength={80} placeholder="3 weeks" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
            </label>
            <div className="sm:col-span-2"><DeadlineField required /></div>
            <label className="text-sm">
              <span className="text-slate-500">Currency</span>
              <select name="currency" defaultValue="KES" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
                {["KES", "USD", "GBP", "EUR", "NGN", "ZAR"].map((currency) => <option key={currency}>{currency}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-500">Lowest total pay</span>
              <input name="budgetMin" required inputMode="decimal" placeholder="500" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="text-slate-500">Highest total pay</span>
              <input name="budgetMax" required inputMode="decimal" placeholder="1500" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
            </label>
            <p className="text-xs text-slate-500 sm:col-span-2">Enter the total the business will pay, as a range in the selected currency, such as 500 to 1500. Talent quotes a preferred amount inside that range.</p>
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="experienceFit" value="first-project" />
              <span>Open to a first verified project. Junior-friendly.</span>
            </label>
          </>
        ) : null}
        {listing === "job" ? (
        <>
        <label className="text-sm">
          <span className="text-slate-500">Role / job title</span>
          <input name="title" required minLength={2} maxLength={160} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Location</span>
          <input name="location" required minLength={2} maxLength={200} defaultValue="Remote" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Role type</span>
          <select name="jobType" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
            <option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="internship">Internship</option><option value="temporary">Temporary</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Work arrangement</span>
          <select name="remote" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
            <option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Experience level</span>
          <select name="experienceLevel" defaultValue="mid" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
            <option value="intern">Intern</option><option value="junior">Junior</option><option value="mid">Mid-level</option><option value="senior">Senior</option><option value="executive">Executive</option>
          </select>
        </label>
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="openToFirstProject" value="yes" />
          <span>Open to a first verified project. Junior-friendly.</span>
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Salary currency</span>
          <select name="currency" defaultValue="KES" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
            {["KES", "USD", "GBP", "EUR", "NGN", "ZAR"].map((currency) => <option key={currency}>{currency}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Minimum salary</span>
          <input name="salaryMin" type="number" min="0" step="1" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Maximum salary</span>
          <input name="salaryMax" type="number" min="0" step="1" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="text-slate-500">Required skills (comma separated)</span>
          <input name="skills" maxLength={2000} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="text-slate-500">Benefits (comma separated)</span>
          <input name="benefits" maxLength={2000} placeholder="Health cover, annual leave, learning budget" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="text-slate-500">Original listing URL (optional)</span>
          <input name="sourceUrl" type="url" maxLength={2048} placeholder="https://…" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
          <span className="mt-1 block text-xs text-slate-500">Use an HTTPS link to the public source listing. LinkedIn-sourced roles must be remote; Raccoon does not scrape or import LinkedIn automatically.</span>
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="text-slate-500">Job description and responsibilities</span>
          <textarea name="descriptionMd" required minLength={40} maxLength={20000} rows={6} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        </>
        ) : null}
        <div className="sm:col-span-2"><ResponseWindowField /></div>
        <div className="sm:col-span-2">
          <button disabled={busy || employers.length === 0} className="button-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60">{busy ? "Posting…" : listing === "project" ? "Publish project" : "Publish job listing"}</button>
          {employers.length === 0 ? <p className="mt-2 text-xs text-slate-500">A business needs an active account before a role can be posted for them.</p> : null}
        </div>
      </form>
      <ActionFeedback message={message} error={error} />
    </section>
  );
}

function ActionFeedback({ message, error }: { message: string; error: string }) {
  return (
    <>
      {message ? <p className="mt-4 text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="mt-4 text-sm text-rose-600" role="alert">{error}</p> : null}
    </>
  );
}
