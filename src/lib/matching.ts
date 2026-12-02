function tokens(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .split(/[^a-z0-9+#]+/)
      .filter((part) => part.length > 1),
  );
}

export function matchScore(profileSkills: string[], jobSkills: string[], resumeText = ""): number {
  const profile = new Set(profileSkills.map((s) => s.toLowerCase()));
  const job = [...new Set(jobSkills.map((s) => s.toLowerCase()))];
  if (job.length === 0) return 40;
  const overlap = job.filter((skill) => profile.has(skill)).length;
  const resume = tokens(resumeText);
  const resumeHits = job.filter((skill) => resume.has(skill)).length;
  const skillScore = overlap / job.length;
  const resumeScore = job.length ? resumeHits / job.length : 0;
  return Math.round(Math.min(99, skillScore * 70 + resumeScore * 25 + 5));
}

export function skillGaps(profileSkills: string[], jobSkills: string[]): string[] {
  const profile = new Set(profileSkills.map((s) => s.toLowerCase()));
  return jobSkills.filter((skill) => !profile.has(skill.toLowerCase()));
}

export const LEARNING_MAP: Record<string, string> = {
  react: "https://react.dev/learn",
  typescript: "https://www.typescriptlang.org/docs/",
  python: "https://docs.python.org/3/tutorial/",
  sql: "https://www.postgresql.org/docs/current/tutorial.html",
  kubernetes: "https://kubernetes.io/docs/tutorials/",
  figma: "https://help.figma.com/",
};
