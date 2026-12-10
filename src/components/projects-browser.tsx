"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui";
import { loadNavAccount } from "@/components/account-menu";

const WORK_TYPES = ["Design", "Engineering", "Writing", "Marketing", "Data", "Operations"] as const;

type Filters = {
  q: string;
  skill: string;
  type: string;
  budgetMin: string;
  budgetMax: string;
};

const emptyFilters: Filters = { q: "", skill: "", type: "", budgetMin: "", budgetMax: "" };

function budgetMajor(value: string) {
  const raw = value.trim();
  if (!raw || !/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) return null;
  return minor;
}

function readFilters(): Filters {
  const params = new URLSearchParams(window.location.search);
  const type = WORK_TYPES.find((item) => item.toLowerCase() === (params.get("type") ?? "").trim().toLowerCase()) ?? "";
  return {
    q: params.get("q")?.trim() ?? "",
    skill: params.get("skill")?.trim() ?? "",
    type,
    budgetMin: params.get("budgetMin")?.trim() ?? "",
    budgetMax: params.get("budgetMax")?.trim() ?? "",
  };
}

function applyFilters(filters: Filters) {
  const q = filters.q.trim().toLowerCase();
  const skill = filters.skill.trim().toLowerCase();
  const type = filters.type.trim().toLowerCase();
  const budgetMin = budgetMajor(filters.budgetMin);
  const budgetMax = budgetMajor(filters.budgetMax);
  const active = Boolean(q || skill || type || budgetMin !== null || budgetMax !== null);
  const projects = [...document.querySelectorAll<HTMLElement>("[data-project-row]")];
  const jobs = [...document.querySelectorAll<HTMLElement>("[data-project-job]")];
  const projectMatches = projects.filter((row) => rowMatches(row, q, skill, type, budgetMin, budgetMax));
  const showAllProjects = active && projectMatches.length === 0 && projects.length > 0;
  for (const row of projects) row.hidden = !showAllProjects && !projectMatches.includes(row);
  for (const row of jobs) row.hidden = !rowMatches(row, "", skill, type, null, null);
  const note = document.querySelector<HTMLElement>("[data-project-fallback]");
  if (note) note.hidden = !showAllProjects;
}

function rowMatches(row: HTMLElement, q: string, skill: string, type: string, budgetMin: number | null, budgetMax: number | null) {
  const haystack = row.dataset.search ?? "";
  const skills = row.dataset.skills ?? "";
  if (q && !haystack.includes(q)) return false;
  if (skill && !skills.split(",").some((item) => item.includes(skill))) return false;
  if (type && !haystack.includes(type)) return false;
  const budget = Number(row.dataset.budget ?? "");
  if (budgetMin !== null && (!Number.isFinite(budget) || budget < budgetMin)) return false;
  if (budgetMax !== null && (!Number.isFinite(budget) || budget > budgetMax)) return false;
  return true;
}

export function ProjectsFilter() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);

  useEffect(() => {
    const next = readFilters();
    setFilters(next);
    applyFilters(next);
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = {
      q: String(data.get("q") ?? "").trim(),
      skill: "",
      type: "",
      budgetMin: "",
      budgetMax: "",
    };
    setFilters(next);
    const params = new URLSearchParams();
    if (next.q) params.set("q", next.q);
    if (next.skill) params.set("skill", next.skill);
    if (next.type) params.set("type", next.type);
    if (next.budgetMin) params.set("budgetMin", next.budgetMin);
    if (next.budgetMax) params.set("budgetMax", next.budgetMax);
    const search = params.toString();
    window.history.replaceState(null, "", search ? `/projects?${search}` : "/projects");
    applyFilters(next);
  }

  return (
    <form className="listing-search" onSubmit={onSubmit}>
      <input key={filters.q} name="q" defaultValue={filters.q} placeholder="Search projects" aria-label="Search projects" />
      <button className="listing-search-button" type="submit">Search</button>
    </form>
  );
}

let appliedPromise: Promise<Set<string>> | null = null;

function loadAppliedIds() {
  if (!appliedPromise) {
    appliedPromise = fetch("/api/projects/applied", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : { ids: [] }))
      .then((body: { ids?: string[] }) => new Set(body.ids ?? []))
      .catch(() => new Set<string>());
  }
  return appliedPromise;
}

export function ProjectPostButton() {
  const [seeker, setSeeker] = useState(false);
  useEffect(() => {
    let live = true;
    void loadNavAccount().then((account) => {
      if (live) setSeeker(account?.role === "seeker");
    });
    return () => {
      live = false;
    };
  }, []);
  if (seeker) return null;
  return <Button href="/projects/new" prefetch={false} className="promise-cta">Post a project</Button>;
}

export function ProjectApply({ projectId, slug }: { projectId: string; slug: string }) {
  const [state, setState] = useState<"guest" | "seeker" | "applied" | "other">("guest");
  useEffect(() => {
    let live = true;
    void loadNavAccount().then(async (account) => {
      if (!live) return;
      if (!account) {
        setState("guest");
        return;
      }
      if (account.role !== "seeker") {
        setState("other");
        return;
      }
      const applied = await loadAppliedIds();
      if (!live) return;
      setState(applied.has(projectId) ? "applied" : "seeker");
    });
    return () => {
      live = false;
    };
  }, [projectId]);
  if (state === "other") return null;
  if (state === "applied") return <p className="text-sm text-[var(--muted)]">Applied</p>;
  if (state === "seeker") {
    return (
      <form action={`/api/projects/${slug}/apply`} method="post">
        <button className="button-primary promise-cta">Apply</button>
      </form>
    );
  }
  return <Button href={`/login?redirectTo=${encodeURIComponent(`/projects/${slug}`)}`}>Sign in to apply</Button>;
}
