export const LEGAL_DOCUMENTS = [
  { slug: "privacy", label: "Privacy policy", href: "/privacy" },
  { slug: "terms", label: "Terms of service", href: "/terms" },
  { slug: "aml-compliance", label: "AML & compliance", href: "/aml-compliance" },
  { slug: "cookie-policy", label: "Cookie policy", href: "/cookie-policy" },
  { slug: "acceptable-use", label: "Acceptable use", href: "/acceptable-use" },
  { slug: "risk-disclosure", label: "Risk disclosure", href: "/risk-disclosure" },
  { slug: "direct-connect-policy", label: "Direct Connect", href: "/direct-connect-policy" },
  { slug: "code-of-conduct", label: "Code of Conduct", href: "/code-of-conduct" },
  { slug: "verification-badges", label: "Verification badges", href: "/verification-badges" },
] as const;

export type LegalDocumentSlug = (typeof LEGAL_DOCUMENTS)[number]["slug"];

export type LegalDocumentSection = {
  title: string;
  body: string;
};

export type LegalDocumentContent = {
  slug: LegalDocumentSlug;
  title: string;
  introduction: string;
  effectiveDate: string;
  sections: LegalDocumentSection[];
};

export type PublishedLegalDocument = LegalDocumentContent & {
  publishedAt: string;
};

export type SiteFaq = {
  question: string;
  answer: string;
};

export const DEFAULT_SITE_FAQS: SiteFaq[] = [
  {
    question: "How do I apply for a role?",
    answer: "Open a listing, complete your identity review and profile, upload a CV, and use Direct Connect for that job before submitting an application.",
  },
  {
    question: "What does Direct Connect pay for?",
    answer: "It unlocks a job-specific introduction after identity review. Pay the fee shown before checkout with Paystack (card) from pricing or Direct Connect. Fees are not collected by M-Pesa and are not sent to a phone number. Payment does not guarantee an interview or an offer.",
  },
  {
    question: "Can employers post jobs?",
    answer: "Yes. Employers can create listings from their dashboard, and authorized Human Resources staff can post on behalf of an active employer.",
  },
  {
    question: "Does Raccoon automatically import LinkedIn jobs?",
    answer: "No. HR can enter a listing and its public source URL; Raccoon does not scrape LinkedIn. LinkedIn-sourced listings must be remote and should only be republished with appropriate authorization.",
  },
];

export function isLegalDocumentSlug(value: unknown): value is LegalDocumentSlug {
  return typeof value === "string" && LEGAL_DOCUMENTS.some((document) => document.slug === value);
}

function isDateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseLegalDocumentInput(input: unknown): LegalDocumentContent | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  const slug = value.slug;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const introduction = typeof value.introduction === "string" ? value.introduction.trim() : "";
  const effectiveDate = value.effectiveDate;
  const sections = value.sections;
  if (
    !isLegalDocumentSlug(slug) ||
    title.length < 3 || title.length > 120 ||
    introduction.length < 20 || introduction.length > 3000 ||
    !isDateOnly(effectiveDate) ||
    !Array.isArray(sections) ||
    sections.length < 1 || sections.length > 30
  ) {
    return null;
  }

  const parsedSections: LegalDocumentSection[] = [];
  let totalTextLength = title.length + introduction.length;
  for (const section of sections) {
    if (!section || typeof section !== "object" || Array.isArray(section)) return null;
    const entry = section as Record<string, unknown>;
    const sectionTitle = typeof entry.title === "string" ? entry.title.trim() : "";
    const body = typeof entry.body === "string" ? entry.body.trim() : "";
    if (sectionTitle.length < 2 || sectionTitle.length > 120 || body.length < 20 || body.length > 15000) return null;
    totalTextLength += sectionTitle.length + body.length;
    parsedSections.push({ title: sectionTitle, body });
  }
  if (totalTextLength > 50_000) return null;
  return { slug, title, introduction, effectiveDate, sections: parsedSections };
}

export function parsePublishedLegalDocument(payload: string): PublishedLegalDocument | null {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const document = parseLegalDocumentInput(value);
  const publishedAt = (value as Record<string, unknown>).publishedAt;
  if (!document || typeof publishedAt !== "string" || !Number.isFinite(Date.parse(publishedAt))) return null;
  return { ...document, publishedAt };
}

export function parseSiteFaqs(input: unknown): SiteFaq[] | null {
  if (!Array.isArray(input) || input.length < 1 || input.length > 12) return null;
  const faqs: SiteFaq[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const value = item as Record<string, unknown>;
    const question = typeof value.question === "string" ? value.question.trim() : "";
    const answer = typeof value.answer === "string" ? value.answer.trim() : "";
    if (question.length < 8 || question.length > 180 || answer.length < 20 || answer.length > 1500) return null;
    faqs.push({ question, answer });
  }
  return faqs;
}

export function parseSiteFaqPayload(payload: string): SiteFaq[] | null {
  try {
    return parseSiteFaqs(JSON.parse(payload));
  } catch {
    return null;
  }
}
