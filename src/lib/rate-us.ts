export const RATE_QUOTE_MAX = 220;

export function inspectRating(stars: unknown, quote: unknown): { stars: number; quote: string } | { error: string } {
  const rating = typeof stars === "number" ? stars : Number(stars);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Choose a rating from 1 to 5 stars." };
  if (typeof quote !== "string") return { error: "Add a comment before posting." };
  const text = quote.replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/\s+/g, " ").trim();
  if (text.length < 8) return { error: "Add a comment before posting." };
  if (text.length > RATE_QUOTE_MAX || /[<>]/.test(text)) return { error: "Keep the comment as plain text, up to 220 characters." };
  return { stars: rating, quote: text };
}

export function ratingNeedsConcern(stars: number) {
  return stars < 4;
}
