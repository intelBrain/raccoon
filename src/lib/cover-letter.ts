export const MAX_COVER_LETTERS = 8;
export const COVER_LETTER_MAX = 4000;

export type CoverLetterDraft = {
  name: string;
  body: string;
};

export function parseCoverLetterTemplate(input: { name: unknown; body: unknown }): CoverLetterDraft {
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (name.length < 2 || name.length > 60) {
    throw new Error("Name the letter in 2 to 60 characters.");
  }
  if (body.length < 20 || body.length > COVER_LETTER_MAX) {
    throw new Error("Write a letter of at least 20 characters.");
  }
  return { name, body };
}

export function sameLetterName(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

export function letterPreview(body: string) {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= 140) return text;
  return `${text.slice(0, 137)}...`;
}
