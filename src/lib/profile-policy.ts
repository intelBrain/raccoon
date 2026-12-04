export const MIN_BIO_LENGTH = 40;

export function hasCompletedBio(bio?: string | null) {
  return Boolean(bio && bio.trim().length >= MIN_BIO_LENGTH);
}

export type SeekerProject = { title: string; summary: string; link: string };

export function skillFitPoints(values: string[]) {
  return values
    .map((value) => value.trim().replace(/\s+/g, " ").slice(0, 160))
    .filter((value) => value.length >= 12)
    .slice(0, 3);
}

export function hasSkillFit(values: string[]) {
  const points = skillFitPoints(values);
  return points.length === 3 && new Set(points.map((point) => point.toLowerCase())).size === 3;
}

export function hasSampleProject(title?: string | null, summary?: string | null) {
  return Boolean(title && title.trim().length >= 3 && summary && summary.trim().length >= 12);
}

export function parseSeekerProject(input: { title?: string; summary?: string; link?: string }): SeekerProject | null | undefined {
  const title = (input.title ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const summary = (input.summary ?? "").trim().replace(/\s+/g, " ").slice(0, 280);
  const link = (input.link ?? "").trim().slice(0, 300);
  if (!title && !summary && !link) return null;
  if (title.length < 3 || summary.length < 12) return undefined;
  if (link && !/^https:\/\/\S+$/i.test(link)) return undefined;
  return { title, summary, link };
}

// null clears an optional salary; undefined rejects a malformed submission.
export function parseProfileSalary(value: unknown): number | null | undefined {
  if (value === null || (typeof value === "string" && !value.trim())) return null;
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) return undefined;
  const amount = Number(value.trim());
  return Number.isInteger(amount) && amount <= 2_147_483_647 ? amount : undefined;
}
