export type GuidePair = { question: string; answer: string };

export const GUIDE_PAIR_LIMIT = 30;
export const GUIDE_QUESTION_MAX = 140;
export const GUIDE_ANSWER_MAX = 400;

const RETIRED_PAY_GROUPS = ["07", "45", "22", "58", "45"];

export function normalizeGuideText(value: string) {
  return value
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[?!.,:;]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function containsRetiredPayNumber(value: string) {
  const digits = value.replace(/\D/g, "");
  let needle = "";
  for (const group of RETIRED_PAY_GROUPS) needle += group;
  return digits.includes(needle);
}

export function isGuidePaymentQuestion(question: string) {
  const query = normalizeGuideText(question);
  const digits = query.replace(/[^\d]/g, "");
  const asksToPayAPhone = /\b(send money|phone number|paybill|till number)\b/.test(query) || /^(?:254)?0?7\d{8}$/.test(digits);
  return asksToPayAPhone || /\b(pay(?:ment)?s?|fee|cost|price|refund|wallet|card|binance|crypto|checkout|mpesa|m-pesa)\b/.test(query);
}

function plainText(value: unknown, max: number): { error: string } | { text: string } {
  if (typeof value !== "string") return { error: "Enter plain text for every question and answer." };
  const normalized = value.replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) return { error: "Every question and answer needs text. Blank rows are not saved." };
  if (/[<>]/.test(normalized)) return { error: "Use plain text only, without HTML." };
  if (normalized.length > max) {
    return { error: `Keep each question to ${GUIDE_QUESTION_MAX} characters and each answer to ${GUIDE_ANSWER_MAX}.` };
  }
  return { text: normalized };
}

export function inspectGuidePairs(value: unknown): { pairs: GuidePair[] } | { error: string } {
  if (!Array.isArray(value)) return { error: "Enter the guide as a list of questions and answers." };
  if (value.length > GUIDE_PAIR_LIMIT) return { error: `Keep the Raccoon guide to ${GUIDE_PAIR_LIMIT} questions.` };
  const pairs: GuidePair[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { error: "Each guide row needs a question and an answer." };
    }
    const record = item as Record<string, unknown>;
    const question = plainText(record.question, GUIDE_QUESTION_MAX);
    const answer = plainText(record.answer, GUIDE_ANSWER_MAX);
    if ("error" in question) return question;
    if ("error" in answer) return answer;
    if (/paystack/i.test(question.text) || /paystack/i.test(answer.text)) {
      return { error: "Guide text cannot name the payment company. Say Direct Connect." };
    }
    if (isGuidePaymentQuestion(question.text) && containsRetiredPayNumber(answer.text)) {
      return { error: "A payment answer cannot include a phone number. Say Direct Connect." };
    }
    pairs.push({ question: question.text, answer: answer.text });
  }
  return { pairs };
}

export function readGuidePairs(payload: string | null | undefined) {
  if (!payload) return [];
  try {
    const parsed = JSON.parse(payload) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const inspected = inspectGuidePairs([item]);
      return "pairs" in inspected ? inspected.pairs : [];
    }).slice(0, GUIDE_PAIR_LIMIT);
  } catch {
    return [];
  }
}

export function matchGuidePair(question: string, pairs: readonly GuidePair[]) {
  const query = normalizeGuideText(question);
  if (!query || pairs.length === 0) return null;
  const exact = pairs.find((pair) => normalizeGuideText(pair.question) === query);
  if (exact) return exact;
  let best: GuidePair | null = null;
  let bestLength = 0;
  for (const pair of pairs) {
    const saved = normalizeGuideText(pair.question);
    if (saved.length < 12) continue;
    const contained = query.includes(saved) || (query.length >= 12 && saved.includes(query));
    if (!contained || saved.length <= bestLength) continue;
    best = pair;
    bestLength = saved.length;
  }
  return best;
}
