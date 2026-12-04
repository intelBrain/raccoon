export type HomepageStatOverrides = {
  openOpportunities: number | null;
  jobSeekers: number | null;
  employers: number | null;
};

const EMPTY: HomepageStatOverrides = { openOpportunities: null, jobSeekers: null, employers: null };

function count(value: unknown) {
  if (value === null || value === "") return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100_000_000) return undefined;
  return value;
}

export function parseHomepageStats(value: unknown): HomepageStatOverrides | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const openOpportunities = count(input.openOpportunities);
  const jobSeekers = count(input.jobSeekers);
  const employers = count(input.employers);
  if (openOpportunities === undefined || jobSeekers === undefined || employers === undefined) return null;
  return { openOpportunities, jobSeekers, employers };
}

export function readHomepageStats(payload: string | null | undefined) {
  if (!payload) return EMPTY;
  try {
    return parseHomepageStats(JSON.parse(payload)) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

export function resolveHomepageStats(
  live: HomepageStatOverrides,
  overrides: HomepageStatOverrides,
) {
  return {
    openOpportunities: overrides.openOpportunities ?? live.openOpportunities ?? 0,
    jobSeekers: overrides.jobSeekers ?? live.jobSeekers ?? 0,
    employers: overrides.employers ?? live.employers ?? 0,
  };
}
