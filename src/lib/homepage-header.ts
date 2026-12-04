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

export type HomepageHeaderStyle = (typeof HOMEPAGE_HEADER_STYLE_OPTIONS)[number][0];
export type HomepageHeaderSize = (typeof HOMEPAGE_HEADER_SIZE_OPTIONS)[number][0];
export type HomepageHeaderAlignment = (typeof HOMEPAGE_HEADER_ALIGNMENT_OPTIONS)[number][0];

export const DEFAULT_HOMEPAGE_HEADER_STYLE: HomepageHeaderStyle = "regular";
export const DEFAULT_HOMEPAGE_HEADER_SIZE: HomepageHeaderSize = "medium";
export const DEFAULT_HOMEPAGE_HEADER_ALIGNMENT: HomepageHeaderAlignment = "left";

export type HomepageHeaderOverride = {
  text: string | null;
  style: HomepageHeaderStyle;
  size: HomepageHeaderSize;
  alignment: HomepageHeaderAlignment;
};

const EMPTY: HomepageHeaderOverride = {
  text: null,
  style: DEFAULT_HOMEPAGE_HEADER_STYLE,
  size: DEFAULT_HOMEPAGE_HEADER_SIZE,
  alignment: DEFAULT_HOMEPAGE_HEADER_ALIGNMENT,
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

function appearance(record: Record<string, unknown> | null) {
  return {
    style: listedChoice(record?.style, HOMEPAGE_HEADER_STYLE_OPTIONS, DEFAULT_HOMEPAGE_HEADER_STYLE),
    size: listedChoice(record?.size, HOMEPAGE_HEADER_SIZE_OPTIONS, DEFAULT_HOMEPAGE_HEADER_SIZE),
    alignment: listedChoice(record?.alignment, HOMEPAGE_HEADER_ALIGNMENT_OPTIONS, DEFAULT_HOMEPAGE_HEADER_ALIGNMENT),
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
