"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ExampleJobCards } from "@/components/example-cards";
import { Card } from "@/components/ui";
import { JobSearchField } from "@/components/job-search-field";
import { VerifiedBadge } from "@/components/verified-badge";
import { experienceLabel, roleTypeLabel, workStyleLabel } from "@/lib/job-input";
import { jobsSearchPath, type JobAlertQuery } from "@/lib/job-watch";
import { isJuniorRole } from "@/lib/pathways";
import { loadNavAccount, type NavAccount } from "@/components/account-menu";

export type ListedJob = {
  slug: string;
  title: string;
  location: string;
  remote: string;
  jobType: string;
  experienceLevel: string;
  openToFirstProject: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string;
  company: string;
  verified: boolean;
  skills: string[];
};

const alertMessages: Record<string, string> = {
  saved: "Search saved.",
  exists: "You are already watching this search.",
  limit: "You can keep up to 8 role alerts. Remove one from your workspace to add another.",
  invalid: "That search could not be saved. Choose a work style and try again.",
  talent: "Role alerts are available on talent accounts.",
};

const emptyQuery: JobAlertQuery = { q: "", location: "", remote: "", junior: false };

function readQuery(): JobAlertQuery & { alert?: string; saved?: string } {
  const params = new URLSearchParams(window.location.search);
  const remote = params.get("remote");
  return {
    q: params.get("q")?.trim() ?? "",
    location: params.get("location")?.trim() ?? "",
    remote: remote === "remote" || remote === "hybrid" || remote === "onsite" ? remote : "",
    junior: params.get("junior") === "1",
    alert: params.get("alert") ?? undefined,
    saved: params.get("saved") ?? undefined,
  };
}

function matches(job: ListedJob, query: JobAlertQuery) {
  if (query.junior && !isJuniorRole(job)) return false;
  if (query.remote && job.remote !== query.remote) return false;
  if (query.location && !job.location.toLowerCase().includes(query.location.toLowerCase())) return false;
  if (!query.q) return true;
  const haystack = [job.title, job.location, job.company, job.jobType, workStyleLabel(job.remote), ...job.skills].join(" ").toLowerCase();
  return haystack.includes(query.q.toLowerCase());
}

export function JobsBoard({ jobs }: { jobs: ListedJob[] }) {
  const [query, setQuery] = useState<JobAlertQuery>(emptyQuery);
  const [notice, setNotice] = useState<{ alert?: string; saved?: string }>({});
  const [account, setAccount] = useState<NavAccount | null>(null);

  useEffect(() => {
    const next = readQuery();
    setQuery({ q: next.q, location: next.location, remote: next.remote, junior: next.junior });
    setNotice({ alert: next.alert, saved: next.saved });
    let live = true;
    void loadNavAccount().then((value) => {
      if (live) setAccount(value);
    });
    return () => {
      live = false;
    };
  }, []);

  const filtered = useMemo(() => jobs.filter((job) => matches(job, query)), [jobs, query]);
  const showingOpenRoles = filtered.length === 0 && jobs.length > 0 && Boolean(query.q || query.location || query.remote || query.junior);
  const listed = showingOpenRoles ? jobs : filtered;
  const alertMessage = notice.alert ? alertMessages[notice.alert] : undefined;

  function applyQuery(next: JobAlertQuery) {
    setQuery(next);
    const path = jobsSearchPath(next);
    window.history.replaceState(null, "", path);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    applyQuery({
      q: String(data.get("q") ?? "").trim(),
      location: "",
      remote: "",
      junior: query.junior,
    });
  }

  return (
    <div className="jobs-page space-y-8">
      <header className="jobs-heading rounded-3xl px-6 py-8 sm:px-9 sm:py-10">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Open roles</h1>
        <p className="mt-3 text-sm font-medium text-slate-600">{listed.length.toLocaleString()} open</p>
      </header>
      <form className="listing-search" onSubmit={onSubmit}>
        <JobSearchField key={query.q} initial={query.q} placeholder="Search roles" label="Search roles" />
        <button className="listing-search-button" type="submit">Search</button>
      </form>
      {alertMessage ? (
        <p role="status" className={notice.alert === "saved" || notice.alert === "exists"
          ? "rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          : "rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"}>
          {alertMessage}
        </p>
      ) : null}
      {notice.saved === "missing" ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">That role is no longer open.</p> : null}
      {notice.saved === "talent" ? <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">Saving a role is available on talent accounts.</p> : null}
      {account?.role === "seeker" ? (
        <form action="/api/jobs/alerts" method="post" className="flex flex-wrap items-center justify-end gap-3">
          <input type="hidden" name="q" value={query.q} />
          <input type="hidden" name="location" value={query.location} />
          <input type="hidden" name="remote" value={query.remote} />
          {query.junior ? <input type="hidden" name="junior" value="1" /> : null}
          <button className="button-ghost min-h-11 rounded-full px-4 text-sm">Watch this search</button>
        </form>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Roles</h2>
        <div className="flex flex-wrap gap-4">
          <Link className="quiet-link text-sm" href="/projects">Browse projects</Link>
          <button
            type="button"
            className="quiet-link text-sm"
            onClick={() => applyQuery({ ...query, junior: !query.junior })}
          >
            {query.junior ? "All roles" : "Junior-friendly"}
          </button>
          {account?.role === "employer" ? <Link className="quiet-link text-sm" href="/employer">Manage your roles</Link> : null}
        </div>
      </div>
      {showingOpenRoles ? (
        <p className="page-note">
          Nothing matched.
        </p>
      ) : null}
      <div className="grid gap-4">
        {listed.map((job) => (
          <Link key={job.slug} href={`/jobs/${job.slug}`} className="job-result-link" prefetch={false}>
            <Card className="job-result-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-4">
                  <span className="company-avatar" aria-hidden="true">{(job.company || "N").slice(0, 1).toUpperCase()}</span>
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold tracking-tight">{job.title}</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {job.company}
                      {job.verified ? (
                        <>{" "}<VerifiedBadge size="sm" variant="employer" label="Human Resources-verified employer" /></>
                      ) : null}
                      {" "}<span aria-hidden="true">·</span> {job.location}
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="job-meta-pill">{workStyleLabel(job.remote)}</span>
                <span className="job-meta-pill">{roleTypeLabel(job.jobType)}</span>
                <span className="job-meta-pill">{experienceLabel(job.experienceLevel)}</span>
                {isJuniorRole(job) ? <span className="job-meta-pill">Junior-friendly</span> : null}
                {job.salaryMin || job.salaryMax ? (
                  <span className="job-salary">
                    {job.salaryMin?.toLocaleString() ?? "—"} – {job.salaryMax?.toLocaleString() ?? "—"} {job.currency}
                  </span>
                ) : null}
              </div>
              {job.skills.length ? <div className="mt-4 flex flex-wrap gap-2">
                {job.skills.map((skill) => (
                  <span key={skill} className="job-skill">{skill}</span>
                ))}
              </div> : null}
            </Card>
          </Link>
        ))}
        {jobs.length === 0 ? (
          <ExampleJobCards note="Example. No open roles yet. A real card shows the studio, work style, pay, and skills." />
        ) : null}
      </div>
    </div>
  );
}
