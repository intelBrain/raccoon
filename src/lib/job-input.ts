import { parseResponseHours } from "./response-window.ts";

export const JOB_CURRENCIES = ["KES", "USD", "GBP", "EUR", "NGN", "ZAR"] as const;
export const JOB_TYPES = ["full-time", "part-time", "contract", "internship", "temporary"] as const;
export const WORK_ARRANGEMENTS = ["remote", "hybrid", "onsite"] as const;
export const EXPERIENCE_LEVELS = ["intern", "junior", "mid", "senior", "executive"] as const;

const WORK_STYLE_LABELS: Record<(typeof WORK_ARRANGEMENTS)[number], string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
};
const ROLE_TYPE_LABELS: Record<(typeof JOB_TYPES)[number], string> = {
  "full-time": "Full-time",
  "part-time": "Part-time",
  contract: "Contract",
  internship: "Internship",
  temporary: "Temporary",
};
const EXPERIENCE_LABELS: Record<(typeof EXPERIENCE_LEVELS)[number], string> = {
  intern: "Intern",
  junior: "Junior",
  mid: "Mid-level",
  senior: "Senior",
  executive: "Executive",
};

function listedLabel(labels: Record<string, string>, value: string) {
  return labels[value] ?? value.replace(/(^|[\s-])(\p{L})/gu, (_, boundary: string, letter: string) => `${boundary}${letter.toUpperCase()}`);
}

export function workStyleLabel(value: string) {
  return listedLabel(WORK_STYLE_LABELS, value);
}

export function roleTypeLabel(value: string) {
  return listedLabel(ROLE_TYPE_LABELS, value);
}

export function experienceLabel(value: string) {
  return listedLabel(EXPERIENCE_LABELS, value);
}

export type ParsedJobInput = {
  title: string;
  descriptionMd: string;
  location: string;
  skills: string[];
  benefits: string[];
  remote: (typeof WORK_ARRANGEMENTS)[number];
  jobType: (typeof JOB_TYPES)[number];
  experienceLevel: (typeof EXPERIENCE_LEVELS)[number];
  salaryMin: number | null;
  salaryMax: number | null;
  currency: (typeof JOB_CURRENCIES)[number];
  source: "raccoon" | "linkedin" | "external";
  sourceUrl: string | null;
  openToFirstProject: boolean;
  responseHours: number;
};

function valueAsText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function isOneOf<T extends readonly string[]>(values: T, value: string): value is T[number] {
  return (values as readonly string[]).includes(value);
}

function optionalAmount(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" && typeof value !== "number") throw new Error("Enter a valid salary range.");
  const amount = typeof value === "string" ? Number(value.trim()) : value;
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 2_147_483_647) {
    throw new Error("Enter a valid salary range.");
  }
  return amount;
}

function list(value: unknown, label: string): string[] {
  if (value === undefined || value === null || value === "") return [];
  const entries = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : null;
  if (!entries || entries.some((entry) => typeof entry !== "string")) {
    throw new Error(`Enter ${label} as a comma-separated list.`);
  }
  const result = entries.map((entry) => entry.trim()).filter(Boolean);
  if (result.length > 50 || result.some((entry) => entry.length > 120)) {
    throw new Error(`${label} must contain at most 50 entries of 120 characters each.`);
  }
  return result;
}

export function parseJobInput(
  input: Record<string, unknown>,
  defaultCurrency = "USD",
  limits?: { minDescription?: number },
): ParsedJobInput {
  const minDescription = limits?.minDescription ?? 40;
  const title = valueAsText(input.title);
  const descriptionMd = valueAsText(input.descriptionMd ?? input.description);
  const location = valueAsText(input.location);
  const currency = valueAsText(input.currency) || defaultCurrency;
  const remote = valueAsText(input.remote) || "remote";
  const jobType = valueAsText(input.jobType) || "full-time";
  const experienceLevel = valueAsText(input.experienceLevel) || "mid";
  const salaryMin = optionalAmount(input.salaryMin);
  const salaryMax = optionalAmount(input.salaryMax);
  const skills = list(input.skills, "skills");
  const benefits = list(input.benefits, "benefits");
  if (input.sourceUrl !== undefined && input.sourceUrl !== null && typeof input.sourceUrl !== "string") {
    throw new Error("Enter a valid HTTPS source listing URL.");
  }
  const rawSourceUrl = valueAsText(input.sourceUrl);
  let sourceUrl: string | null = null;
  let source: ParsedJobInput["source"] = "raccoon";
  if (rawSourceUrl) {
    if (rawSourceUrl.length > 2048) throw new Error("The source listing URL must be at most 2048 characters.");
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawSourceUrl);
    } catch {
      throw new Error("Enter a valid HTTPS source listing URL.");
    }
    if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password) {
      throw new Error("Source listing links must use HTTPS and cannot contain credentials.");
    }
    sourceUrl = parsedUrl.toString();
    const isLinkedIn = parsedUrl.hostname === "linkedin.com" || parsedUrl.hostname.endsWith(".linkedin.com");
    source = isLinkedIn ? "linkedin" : "external";
    if (isLinkedIn && remote !== "remote") {
      throw new Error("LinkedIn-sourced job listings must be remote.");
    }
  }

  if (
    title.length < 2 ||
    title.length > 160 ||
    descriptionMd.length < minDescription ||
    descriptionMd.length > 20_000 ||
    location.length < 2 ||
    location.length > 200 ||
    !isOneOf(JOB_CURRENCIES, currency) ||
    !isOneOf(JOB_TYPES, jobType) ||
    !isOneOf(WORK_ARRANGEMENTS, remote) ||
    !isOneOf(EXPERIENCE_LEVELS, experienceLevel) ||
    (salaryMin !== null && salaryMax !== null && salaryMax < salaryMin)
  ) {
    throw new Error("Check the job title, description, location, role type, work arrangement, experience, salary, and currency.");
  }

  return {
    title,
    descriptionMd,
    location,
    skills,
    benefits,
    remote,
    jobType,
    experienceLevel,
    salaryMin,
    salaryMax,
    currency,
    source,
    sourceUrl,
    openToFirstProject: input.openToFirstProject === true || input.openToFirstProject === "yes" || input.openToFirstProject === "on",
    responseHours: parseResponseHours(input.responseHours),
  };
}
