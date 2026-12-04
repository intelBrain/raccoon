export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function completenessScore(input: {
  headline?: string | null;
  bio?: string | null;
  skills: string[];
  resumeText?: string | null;
  salaryMin?: number | null;
  locations: string[];
  skillFit?: boolean;
  project?: boolean;
}): number {
  let score = 10;
  if (input.headline) score += 10;
  if (input.bio && input.bio.length > 40) score += 10;
  if (input.skills.length >= 3) score += 15;
  if (input.resumeText) score += 15;
  if (input.salaryMin) score += 10;
  if (input.locations.length) score += 10;
  if (input.skillFit) score += 15;
  if (input.project) score += 15;
  return Math.min(100, score);
}
