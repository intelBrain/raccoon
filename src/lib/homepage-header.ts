export const DEFAULT_HOMEPAGE_HEADER = "Succeeding in International Remote Work";
export const HOMEPAGE_HEADER_MAX_LENGTH = 120;

export const HOMEPAGE_HEADER_STYLE_OPTIONS = [
  ["regular", "Regular"],
  ["italic", "Italic"],
] as const;

export const HOMEPAGE_HEADER_SIZE_OPTIONS = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
  ["extra-large", "Extra large"],
] as const;

export const HOMEPAGE_HEADER_ALIGNMENT_OPTIONS = [
  ["left", "Left"],
  ["center", "Center"],
  ["right", "Right"],
] as const;

export const HOMEPAGE_HEADER_COLOR_OPTIONS = [
  ["white", "White"],
  ["ivory", "Ivory"],
  ["sand", "Sand"],
  ["sky", "Sky"],
  ["mint", "Mint"],
] as const;

export const HOMEPAGE_HEADER_COLOR_HEX = {
  white: "#ffffff",
  ivory: "#f7fbf8",
  sand: "#f3e6c8",
  sky: "#d7ecff",
  mint: "#d9f5ea",
} as const;

export const HOMEPAGE_HEADER_MOTION_OPTIONS = [
  ["playing", "Playing"],
  ["still", "Still"],
] as const;

export type HomepageHeaderStyle = (typeof HOMEPAGE_HEADER_STYLE_OPTIONS)[number][0];
export type HomepageHeaderSize = (typeof HOMEPAGE_HEADER_SIZE_OPTIONS)[number][0];
export type HomepageHeaderAlignment = (typeof HOMEPAGE_HEADER_ALIGNMENT_OPTIONS)[number][0];
export type HomepageHeaderColor = keyof typeof HOMEPAGE_HEADER_COLOR_HEX;
export type HomepageHeaderMotion = (typeof HOMEPAGE_HEADER_MOTION_OPTIONS)[number][0];

export const DEFAULT_HOMEPAGE_HEADER_STYLE: HomepageHeaderStyle = "regular";
export const DEFAULT_HOMEPAGE_HEADER_SIZE: HomepageHeaderSize = "medium";
export const DEFAULT_HOMEPAGE_HEADER_ALIGNMENT: HomepageHeaderAlignment = "left";
export const DEFAULT_HOMEPAGE_HEADER_COLOR: HomepageHeaderColor = "ivory";
export const DEFAULT_HOMEPAGE_HEADER_PHOTO_MOTION: HomepageHeaderMotion = "playing";
export const DEFAULT_HOMEPAGE_HEADER_TEXT_MOTION: HomepageHeaderMotion = "playing";

export type HomepageHeaderOverride = {
  text: string | null;
  style: HomepageHeaderStyle;
  size: HomepageHeaderSize;
  alignment: HomepageHeaderAlignment;
  color: HomepageHeaderColor;
  photoMotion: HomepageHeaderMotion;
  textMotion: HomepageHeaderMotion;
};

const EMPTY: HomepageHeaderOverride = {
  text: null,
  style: DEFAULT_HOMEPAGE_HEADER_STYLE,
  size: DEFAULT_HOMEPAGE_HEADER_SIZE,
  alignment: DEFAULT_HOMEPAGE_HEADER_ALIGNMENT,
  color: DEFAULT_HOMEPAGE_HEADER_COLOR,
  photoMotion: DEFAULT_HOMEPAGE_HEADER_PHOTO_MOTION,
  textMotion: DEFAULT_HOMEPAGE_HEADER_TEXT_MOTION,
};

function plainHeading(value: string) {
  const normalized = value
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return null;
  if (/[<>]/.test(normalized) || normalized.length > HOMEPAGE_HEADER_MAX_LENGTH) return undefined;
  return normalized;
}

function listedChoice<T extends string>(
  value: unknown,
  options: readonly (readonly [T, string])[],
  fallback: T,
) {
  if (typeof value !== "string" || /[<>]/.test(value)) return fallback;
  const normalized = value.trim().toLowerCase().replace(/\s+/g, "-");
  return options.find(([option]) => option === normalized)?.[0] ?? fallback;
}

export function homepageHeaderColorHex(value: unknown) {
  const color = listedChoice(value, HOMEPAGE_HEADER_COLOR_OPTIONS, DEFAULT_HOMEPAGE_HEADER_COLOR);
  return HOMEPAGE_HEADER_COLOR_HEX[color];
}

function appearance(record: Record<string, unknown> | null) {
  return {
    style: listedChoice(record?.style, HOMEPAGE_HEADER_STYLE_OPTIONS, DEFAULT_HOMEPAGE_HEADER_STYLE),
    size: listedChoice(record?.size, HOMEPAGE_HEADER_SIZE_OPTIONS, DEFAULT_HOMEPAGE_HEADER_SIZE),
    alignment: listedChoice(record?.alignment, HOMEPAGE_HEADER_ALIGNMENT_OPTIONS, DEFAULT_HOMEPAGE_HEADER_ALIGNMENT),
    color: listedChoice(record?.color, HOMEPAGE_HEADER_COLOR_OPTIONS, DEFAULT_HOMEPAGE_HEADER_COLOR),
    photoMotion: listedChoice(record?.photoMotion, HOMEPAGE_HEADER_MOTION_OPTIONS, DEFAULT_HOMEPAGE_HEADER_PHOTO_MOTION),
    textMotion: listedChoice(record?.textMotion, HOMEPAGE_HEADER_MOTION_OPTIONS, DEFAULT_HOMEPAGE_HEADER_TEXT_MOTION),
  };
}

export function parseHomepageHeader(value: unknown): HomepageHeaderOverride | null {
  const record = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
  const raw = record ? record.text : value;
  const chosen = appearance(record);
  if (raw === null || raw === undefined) return { text: null, ...chosen };
  if (typeof raw !== "string") return null;
  const text = plainHeading(raw);
  if (text === undefined) return null;
  return { text, ...chosen };
}

export function readHomepageHeader(payload: string | null | undefined) {
  if (!payload) return EMPTY;
  try {
    return parseHomepageHeader(JSON.parse(payload)) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

export function resolveHomepageHeader(override: HomepageHeaderOverride) {
  return override.text ?? DEFAULT_HOMEPAGE_HEADER;
}

export const HOMEPAGE_COPY_FIELDS = [
  ["brandEyebrow", "Brand line", 40, "Raccoon"],
  ["promisePrimary", "First promise", 80, "Get real project work done"],
  ["promiseSecondary", "Second promise", 80, "Build verified skills and get paid"],
  ["heroLead", "Hero supporting line", 280, "Post a project or apply in one click. Pay only when you choose to connect. A verified card appears after both sides finish and Direct Connect confirms the same charge."],
  ["buttonBusiness", "For businesses button", 40, "For businesses"],
  ["buttonPostProject", "Post a project button", 40, "Post a project"],
  ["buttonBrowseProjects", "Browse projects button", 40, "Browse projects"],
  ["buttonJoinTalent", "Join as talent button", 40, "Join as talent"],
  ["aside", "Jobs aside", 120, "Jobs stay on Raccoon."],
  ["asideLink", "Jobs aside link", 40, "Browse open roles"],
  ["verifiedEyebrow", "Released cards label", 40, "VERIFIED WORK"],
  ["verifiedTitle", "Released cards title", 80, "Recent outcome cards"],
  ["previewEyebrow", "Card section label", 40, "VERIFIED WORK"],
  ["previewTitle", "Card section title", 80, "Recent outcome cards"],
  ["exampleNote", "Card section note", 240, "Each card shows a title, the skills used, the outcome, the date, and the Verified on Raccoon badge."],
  ["resultsLink", "Results link", 40, "Verified work"],
  ["jobsEyebrow", "Open roles label", 40, "JOBS"],
  ["jobsTitle", "Open roles title", 80, "Open roles"],
  ["jobsLink", "Open roles link", 40, "View all open roles"],
  ["businessEyebrow", "Businesses label", 40, "BUSINESSES"],
  ["businessTitle", "Businesses title", 80, "Get real project work done"],
  ["businessBody", "Businesses supporting line", 280, "Describe the deliverables, skills, timeline, and budget. Review applicants, then pay when you accept someone."],
  ["businessButton", "Businesses button", 40, "Post a project"],
  ["talentEyebrow", "Talent label", 40, "TALENT"],
  ["talentTitle", "Talent title", 80, "Build verified skills and get paid"],
  ["talentBody", "Talent supporting line", 280, "Apply in one click. A card is added only after both sides mark the work complete and Direct Connect confirms the charge."],
  ["talentButton", "Talent button", 40, "Browse projects"],
  ["rolesEyebrow", "Roles label", 40, "JOBS"],
  ["rolesTitle", "Roles title", 80, "Roles stay here too"],
  ["rolesBody", "Roles supporting line", 280, "Search open jobs and follow each application. Awarding work still needs a sample project, a CV, three reasons, and a paid Direct Connect."],
  ["rolesButton", "Roles button", 40, "Browse jobs"],
  ["figureProjects", "Open projects figure", 40, "Open projects"],
  ["figureProjectsDetail", "Open projects detail", 60, "Ready to apply"],
  ["figureJobs", "Open jobs figure", 40, "Open jobs"],
  ["figureJobsDetail", "Open jobs detail", 60, "Ready to explore"],
  ["figureTalent", "Talent figure", 40, "Talent"],
  ["figureTalentDetail", "Talent figure detail", 80, "With an active account"],
  ["figureBusinesses", "Businesses figure", 40, "Businesses"],
  ["figureBusinessesDetail", "Businesses figure detail", 80, "With an active account"],
] as const;

export type HomepageCopyKey = (typeof HOMEPAGE_COPY_FIELDS)[number][0];
export type HomepageCopy = Record<HomepageCopyKey, string | null>;

export const DEFAULT_HOMEPAGE_COPY = Object.fromEntries(
  HOMEPAGE_COPY_FIELDS.map(([key, , , fallback]) => [key, fallback]),
) as Record<HomepageCopyKey, string>;

function emptyHomepageCopy(): HomepageCopy {
  return Object.fromEntries(HOMEPAGE_COPY_FIELDS.map(([key]) => [key, null])) as HomepageCopy;
}

function plainLine(value: unknown, max: number) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const normalized = value
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return null;
  if (/[<>]/.test(normalized) || normalized.length > max) return undefined;
  return normalized;
}

export function parseHomepageCopy(value: unknown): HomepageCopy | null {
  if (value === null || value === undefined) return emptyHomepageCopy();
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const source = "copy" in record ? record.copy : record;
  if (source === null || source === undefined) return emptyHomepageCopy();
  if (typeof source !== "object" || Array.isArray(source)) return null;
  const input = source as Record<string, unknown>;
  const copy = emptyHomepageCopy();
  for (const [key, , max] of HOMEPAGE_COPY_FIELDS) {
    if (!(key in input)) continue;
    const line = plainLine(input[key], max);
    if (line === undefined) return null;
    copy[key] = line;
  }
  return copy;
}

export function readHomepageCopy(payload: string | null | undefined) {
  if (!payload) return emptyHomepageCopy();
  try {
    return parseHomepageCopy(JSON.parse(payload)) ?? emptyHomepageCopy();
  } catch {
    return emptyHomepageCopy();
  }
}

export function resolveHomepageCopy(copy: HomepageCopy) {
  return Object.fromEntries(
    HOMEPAGE_COPY_FIELDS.map(([key, , , fallback]) => {
      const value = copy[key];
      const text = !value
        || (key === "resultsLink" && value === "See recent results")
        || (key === "exampleNote" && value === "Each card shows a title, the skills used, the outcome, the date, and the Verified Globally on Raccoon badge.")
        ? fallback
        : value;
      return [key, text];
    }),
  ) as Record<HomepageCopyKey, string>;
}
