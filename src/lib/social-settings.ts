export const SOCIAL_PLATFORMS = [
  { id: "x", label: "X", hosts: ["x.com", "twitter.com"], base: "https://x.com/" },
  { id: "facebook", label: "Facebook", hosts: ["facebook.com", "fb.com"], base: "https://facebook.com/" },
  { id: "instagram", label: "Instagram", hosts: ["instagram.com"], base: "https://instagram.com/" },
  { id: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"], base: "https://linkedin.com/company/" },
  { id: "tiktok", label: "TikTok", hosts: ["tiktok.com"], base: "https://tiktok.com/@" },
  { id: "threads", label: "Threads", hosts: ["threads.net"], base: "https://threads.net/@" },
  { id: "whatsapp", label: "WhatsApp", hosts: ["whatsapp.com", "wa.me"], base: "https://wa.me/" },
] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number]["id"];
export type SocialLinks = Record<SocialPlatform, string>;

export function emptySocialLinks(): SocialLinks {
  return { x: "", facebook: "", instagram: "", linkedin: "", tiktok: "", threads: "", whatsapp: "" };
}

function platformDefinition(platform: SocialPlatform) {
  return SOCIAL_PLATFORMS.find((item) => item.id === platform)!;
}

export function normalizeSocialLink(platform: SocialPlatform, input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim();
  if (!value) return "";
  if (value.length > 2048) return null;
  const definition = platformDefinition(platform);

  if (/^https:\/\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const allowedHosts: readonly string[] = definition.hosts;
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !allowedHosts.includes(host) ||
      url.pathname === "/"
    ) {
      return null;
    }
    return `https://${host}${url.pathname.replace(/\/+$/, "")}`;
  }

  if (platform === "whatsapp") {
    const phone = value.replace(/[\s().-]/g, "").replace(/^\+/, "");
    if (!/^\d{8,15}$/.test(phone)) return null;
    return `${definition.base}${phone}`;
  }

  const handle = value.replace(/^@/, "").replace(/\/+$/, "");
  if (!/^[A-Za-z0-9._-]{1,60}$/.test(handle)) return null;
  return `${definition.base}${handle}`;
}

export function parseSocialLinksInput(input: unknown): SocialLinks | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const values = input as Record<string, unknown>;
  const links = emptySocialLinks();
  for (const platform of SOCIAL_PLATFORMS) {
    if (platform.id === "whatsapp" && values.whatsapp === undefined) continue;
    const normalized = normalizeSocialLink(platform.id, values[platform.id]);
    if (normalized === null) return null;
    links[platform.id] = normalized;
  }
  return links;
}

export function parseSocialLinksPayload(payload: string): SocialLinks {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    throw new Error("Social media settings contain invalid JSON.");
  }
  const links = parseSocialLinksInput(value);
  if (!links) throw new Error("Social media settings need administrator review.");
  return links;
}
