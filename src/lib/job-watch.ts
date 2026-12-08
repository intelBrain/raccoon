import { isJuniorRole } from "./pathways.ts";

export const MAX_JOB_ALERTS = 8;

const REMOTE_VALUES = ["", "remote", "hybrid", "onsite"] as const;

export type JobAlertQuery = {
  q: string;
  location: string;
  remote: (typeof REMOTE_VALUES)[number];
  junior: boolean;
};

export type AlertJob = {
  title: string;
  description: string;
  location: string;
  company: string;
  skills: string[];
  remote: string;
  experienceLevel: string;
  openToFirstProject: boolean;
};

function clip(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").slice(0, 80);
}

export function parseAlertQuery(value: unknown): JobAlertQuery | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const remote = typeof record.remote === "string" ? record.remote : "";
  if (!(REMOTE_VALUES as readonly string[]).includes(remote)) return null;
  return {
    q: clip(record.q),
    location: clip(record.location),
    remote: remote as JobAlertQuery["remote"],
    junior: record.junior === true || record.junior === "1" || record.junior === "true",
  };
}

export function alertSignature(query: JobAlertQuery) {
  return JSON.stringify({
    q: query.q.toLowerCase(),
    location: query.location.toLowerCase(),
    remote: query.remote,
    junior: query.junior,
  });
}

export function alertLabel(query: JobAlertQuery) {
  const parts = [
    query.q,
    query.location,
    query.remote,
    query.junior ? "junior-friendly" : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Any new open role";
}

export function jobMatchesAlert(job: AlertJob, query: JobAlertQuery) {
  if (query.junior && !isJuniorRole(job)) return false;
  if (query.remote && job.remote !== query.remote) return false;
  if (query.location && !job.location.toLowerCase().includes(query.location.toLowerCase())) return false;
  if (!query.q) return true;
  const haystack = [job.title, job.description, job.location, job.company, ...job.skills].join(" ").toLowerCase();
  return haystack.includes(query.q.toLowerCase());
}

export function jobsSearchPath(query: JobAlertQuery, extra?: Record<string, string>) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.location) params.set("location", query.location);
  if (query.remote) params.set("remote", query.remote);
  if (query.junior) params.set("junior", "1");
  for (const [key, value] of Object.entries(extra ?? {})) params.set(key, value);
  const search = params.toString();
  return search ? `/jobs?${search}` : "/jobs";
}
