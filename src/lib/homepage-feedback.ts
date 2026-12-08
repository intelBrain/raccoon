export type FeedbackRole = "talent" | "business";

export type FeedbackPost = {
  name: string;
  role: FeedbackRole;
  stars: number;
  quote: string;
};

export const FEEDBACK_LIMIT = 8;
export const FEEDBACK_NAME_MAX = 40;
export const FEEDBACK_QUOTE_MAX = 220;

export const DEFAULT_FEEDBACK: FeedbackPost[] = [
  {
    name: "Amara Okonkwo",
    role: "talent",
    stars: 5,
    quote: "I sent the page, we both marked it complete, and the verified card appeared on my profile the same day.",
  },
  {
    name: "James Whitfield",
    role: "business",
    stars: 5,
    quote: "The brief took a few minutes. I could see who had already finished similar work before I accepted anyone.",
  },
  {
    name: "Lina Mensah",
    role: "talent",
    stars: 4,
    quote: "Direct Connect was the fee I paid to be considered. The rest was a sample project, a CV, and three skill points.",
  },
  {
    name: "Priya Shah",
    role: "business",
    stars: 5,
    quote: "Files and messages stayed in one workspace until both of us marked the work done.",
  },
];

function plain(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/\s+/g, " ").trim();
  if (!text || text.length > max || /[<>]/.test(text) || /paystack/i.test(text)) return null;
  return text;
}

export function inspectFeedbackPosts(value: unknown): { posts: FeedbackPost[] } | { error: string } {
  if (!Array.isArray(value)) return { error: "Send the feedback as a list of posts." };
  if (value.length > FEEDBACK_LIMIT) return { error: `Keep the homepage to ${FEEDBACK_LIMIT} posts.` };
  const posts: FeedbackPost[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return { error: "Each post needs a name, a role, a star rating, and a quote." };
    const record = item as Record<string, unknown>;
    const name = plain(record.name, FEEDBACK_NAME_MAX);
    const quote = plain(record.quote, FEEDBACK_QUOTE_MAX);
    const role = record.role === "business" ? "business" : record.role === "talent" ? "talent" : null;
    const stars = typeof record.stars === "number" ? record.stars : Number(record.stars);
    if (!name || !quote || !role || !Number.isInteger(stars) || stars < 1 || stars > 5) {
      return { error: "Each post needs a name, Talent or Business, 1 to 5 stars, and a short quote. Do not name the payment company." };
    }
    posts.push({ name, role, stars, quote });
  }
  return { posts };
}

export function readFeedbackPosts(payload: string | null | undefined) {
  if (!payload) return [];
  try {
    const parsed = JSON.parse(payload) as unknown;
    const inspected = inspectFeedbackPosts(parsed);
    return "posts" in inspected ? inspected.posts : [];
  } catch {
    return [];
  }
}
