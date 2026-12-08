import { skillKeys } from "./matching.ts";
import { parseResponseHours } from "./response-window.ts";
import { parseExperienceFit, parsePaymentSplit, parseShowTeamNames, parseTeamSize } from "./pathways.ts";
import { hasSampleProject, hasSkillFit } from "./profile-policy.ts";

export const PROJECT_STATUSES = ["open", "accepted", "in_progress", "completed", "cancelled"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const ESCROW_STATUSES = ["awaiting_payment", "held", "released", "failed", "refunded"] as const;
export type EscrowStatus = (typeof ESCROW_STATUSES)[number];

export type ProviderConfirmation = {
  status: "success" | "failed";
  amountMinor: number;
  currency: string;
  reference: string;
};

export type FundsProofInput = {
  projectStatus: ProjectStatus;
  escrowStatus: EscrowStatus;
  expectedAmountMinor: number;
  expectedCurrency: string;
  expectedReference: string;
  providerResult: ProviderConfirmation | null;
};

export type HoldDecision = {
  projectStatus: ProjectStatus;
  escrowStatus: EscrowStatus;
  held: boolean;
  releasePayment: false;
  createPortfolio: false;
  reason: string;
};

export type SettlementInput = FundsProofInput & {
  employerMarked: boolean;
  seekerMarked: boolean;
};

export type SettlementDecision = {
  projectStatus: ProjectStatus;
  escrowStatus: EscrowStatus;
  releasePayment: boolean;
  createPortfolio: boolean;
  reason: string;
};

export type ParsedProjectInput = {
  title: string;
  deliverables: string;
  skills: string[];
  timeline: string;
  budgetMinor: number;
  currency: string;
  deadlineAt: Date | null;
  teamSize: number;
  paymentSplit: "leader" | "equal";
  experienceFit: "any" | "first-project";
  showTeamNames: boolean;
  responseHours: number;
};

export const VERIFIED_BADGE = "Verified on Raccoon";

export type PublicPortfolioCard = {
  title: string;
  skills: string[];
  outcome: string;
  completedAt: string | null;
  badge: typeof VERIFIED_BADGE;
};

export type FxQuote = {
  rate: number;
  date: string;
};

const UNCONFIRMED = "Direct Connect has not confirmed this payment. The talent has not been paid.";
const MISMATCH = "The Direct Connect confirmation does not match this project's amount, currency, or reference. Payment was not released.";
const BOTH_MARKS = "Both the business and the talent must mark the project complete.";

export function paystackIsConfigured(secret: string | undefined) {
  return (secret ?? "").trim().length >= 16;
}

export function asProjectStatus(value: string): ProjectStatus {
  if ((PROJECT_STATUSES as readonly string[]).includes(value)) return value as ProjectStatus;
  throw new Error("This project has an unknown status.");
}

export function asEscrowStatus(value: string): EscrowStatus {
  if ((ESCROW_STATUSES as readonly string[]).includes(value)) return value as EscrowStatus;
  throw new Error("This payment has an unknown status.");
}

export function projectStatusLabel(status: ProjectStatus) {
  if (status === "in_progress") return "In progress";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function escrowStatusLabel(status: EscrowStatus) {
  if (status === "awaiting_payment") return "Payment due";
  if (status === "held") return "Held securely";
  if (status === "released") return "Paid out";
  if (status === "refunded") return "Refunded";
  return "Not paid";
}

export function formatProjectMoney(amountMinor: number, currency: string) {
  const code = currency.trim().toUpperCase();
  const major = (amountMinor / 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${code} ${major}`;
}

export function portfolioSummary(deliverables: string) {
  const summary = deliverables.trim().replace(/\s+/g, " ");
  if (summary.length <= 280) return summary;
  return `${summary.slice(0, 277)}...`;
}

export function skillOverlap(projectSkills: string[], seekerSkills: string[]) {
  const wanted = new Set(seekerSkills.map((skill) => skill.trim().toLowerCase()).filter(Boolean));
  if (wanted.size === 0) return 0;
  const matched = new Set(projectSkills.map((skill) => skill.trim().toLowerCase()).filter((skill) => wanted.has(skill)));
  return matched.size;
}

export function rankOpenProjects<T extends { skills: string[]; createdAt: number; similarCompleted?: number }>(projects: T[], seekerSkills: string[]) {
  return [...projects].sort((left, right) => {
    const score = skillOverlap(right.skills, seekerSkills) - skillOverlap(left.skills, seekerSkills);
    if (score !== 0) return score;
    const similar = (right.similarCompleted ?? 0) - (left.similarCompleted ?? 0);
    if (similar !== 0) return similar;
    return right.createdAt - left.createdAt;
  });
}

export function matchingSkillNames(left: string[], right: string[]) {
  const wanted = skillKeys(right);
  const names: string[] = [];
  const seen = new Set<string>();
  for (const skill of left) {
    const trimmed = skill.trim();
    const key = trimmed.toLowerCase();
    if (!key || seen.has(key)) continue;
    if (![...skillKeys([trimmed])].some((item) => wanted.has(item))) continue;
    seen.add(key);
    names.push(trimmed);
  }
  return names;
}

export function similarCompletedCount(verifiedSkillSets: string[][], overlap: string[]) {
  if (overlap.length === 0) return 0;
  const wanted = [...skillKeys(overlap)];
  if (wanted.length === 0) return 0;
  return verifiedSkillSets.filter((skills) => {
    const keys = skillKeys(skills);
    return wanted.some((skill) => keys.has(skill));
  }).length;
}

export function matchReason(overlap: string[], similarCompleted: number) {
  const names = overlap.map((skill) => skill.trim()).filter(Boolean);
  if (names.length === 0) return "Open to new talent";
  const count = Number.isFinite(similarCompleted) && similarCompleted > 0 ? Math.floor(similarCompleted) : 0;
  if (count === 0) return `Skill match · ${names.slice(0, 3).join(", ")}`;
  const noun = count === 1 ? "project" : "projects";
  return `Strong skill match · ${count} similar ${noun} completed`;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function parseProjectBudget(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error("Enter a budget in the currency you chose.");
  }
  const raw = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new Error("Enter a budget with up to two decimal places, such as 1500 or 1500.50.");
  }
  const [whole, fraction = ""] = raw.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor < 100 || minor > 100_000_000) {
    throw new Error("Enter a budget from 1.00 to 1,000,000.00. The amount is stored in the currency you chose.");
  }
  return minor;
}

export function parsePayRange(min: unknown, max: unknown) {
  const minMinor = parseProjectBudget(min);
  const maxMinor = parseProjectBudget(max);
  if (minMinor > maxMinor) throw new Error("The lowest pay cannot be higher than the highest pay.");
  return { minMinor, maxMinor };
}

export function postedPayRange(minMinor: number | null | undefined, maxMinor: number | null | undefined) {
  if (minMinor == null || maxMinor == null) return null;
  if (!Number.isSafeInteger(minMinor) || !Number.isSafeInteger(maxMinor) || minMinor > maxMinor) return null;
  return { minMinor, maxMinor };
}

/** Preferred pay is required only when the project posted a range. The quote must sit inside that range. */
export function parsePreferredPay(value: unknown, range: { minMinor: number; maxMinor: number } | null) {
  const empty = value == null || (typeof value === "string" && value.trim() === "");
  if (!range) return null;
  if (empty) throw new Error("Enter your preferred pay inside the posted range.");
  const quote = parseProjectBudget(value);
  if (quote < range.minMinor || quote > range.maxMinor) {
    throw new Error("Enter a preferred pay inside the posted range.");
  }
  return quote;
}

export function parseProjectSkills(value: unknown) {
  const source = Array.isArray(value) ? value.join(",") : text(value);
  if (Array.isArray(value) && value.some((entry) => typeof entry !== "string")) {
    throw new Error("Enter skills separated by commas.");
  }
  const skills: string[] = [];
  const seen = new Set<string>();
  for (const part of source.split(",")) {
    const skill = part.trim();
    if (!skill) continue;
    if (skill.length > 40) throw new Error("Each skill must be 40 characters or fewer.");
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    skills.push(skill);
  }
  if (skills.length === 0) throw new Error("Add at least one skill, separated by commas.");
  if (skills.length > 20) throw new Error("List at most 20 skills.");
  return skills;
}

export function parseProjectInput(input: Record<string, unknown>, limits?: { minDeliverables?: number }): ParsedProjectInput {
  const minDeliverables = limits?.minDeliverables ?? 20;
  const title = text(input.title);
  const deliverables = text(input.deliverables);
  const timeline = text(input.timeline);
  const currency = text(input.currency).toUpperCase();
  if (title.length < 4 || title.length > 80) throw new Error("Enter a project title between 4 and 80 characters.");
  if (deliverables.length < minDeliverables || deliverables.length > 2000) {
    throw new Error(`Describe the deliverables in ${minDeliverables} to 2000 characters.`);
  }
  if (timeline.length < 2 || timeline.length > 80) throw new Error("Enter a timeline, such as 2 weeks or 10 days.");
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error("Choose a 3-letter currency. The budget is stored in that currency.");
  }
  const teamSize = parseTeamSize(input.teamSize);
  return {
    title,
    deliverables,
    skills: parseProjectSkills(input.skills),
    timeline,
    budgetMinor: parseProjectBudget(input.budget),
    currency,
    deadlineAt: parseOptionalDeadline(input.deadlineAt),
    teamSize,
    paymentSplit: parsePaymentSplit(input.paymentSplit, teamSize),
    experienceFit: parseExperienceFit(input.experienceFit ?? input.firstProject),
    showTeamNames: parseShowTeamNames(input.showTeamNames),
    responseHours: parseResponseHours(input.responseHours),
  };
}

export function parseOptionalDeadline(value: unknown) {
  if (value == null) return null;
  if (typeof value !== "string") throw new Error("Enter a deadline with a time. It is stored in UTC.");
  const raw = value.trim();
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(raw)) {
    throw new Error("Enter a deadline with a time. It is stored in UTC.");
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) throw new Error("Enter a valid deadline.");
  return date;
}

export function parseOutcomeNote(value: unknown) {
  if (value == null) return null;
  if (typeof value !== "string") throw new Error("Keep the outcome note as text.");
  const note = value.trim().replace(/\s+/g, " ");
  if (!note) return null;
  if (note.length > 280) throw new Error("Keep the outcome note to 280 characters.");
  return note;
}

export function portfolioOutcome(deliverables: string, notes: Array<string | null | undefined>) {
  const written = notes.map((note) => (note ?? "").trim()).filter(Boolean);
  if (written.length === 0) return portfolioSummary(deliverables);
  return portfolioSummary(written.join(" "));
}

export function publishedOutcome(outcomeSummary: string | null | undefined, deliverablesSummary: string) {
  const outcome = (outcomeSummary ?? "").trim();
  if (outcome) return outcome;
  return deliverablesSummary.trim();
}

export function publicPortfolioCard(input: {
  releasePayment: boolean;
  createPortfolio: boolean;
  escrowStatus: EscrowStatus;
  projectStatus: ProjectStatus;
  title: string;
  skills: string[];
  deliverables: string;
  outcomeNotes?: Array<string | null | undefined>;
  completedAt?: string | null;
}): PublicPortfolioCard | null {
  if (!input.releasePayment || !input.createPortfolio) return null;
  if (input.escrowStatus !== "released" || input.projectStatus !== "completed") return null;
  return {
    title: input.title,
    skills: input.skills,
    outcome: portfolioOutcome(input.deliverables, input.outcomeNotes ?? []),
    completedAt: input.completedAt ?? null,
    badge: VERIFIED_BADGE,
  };
}

const RATE_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function conversionCaption(amountMinor: number, currency: string, quote: FxQuote | null) {
  const code = currency.trim().toUpperCase();
  if (code === "USD") return null;
  if (!quote || !Number.isFinite(quote.rate) || quote.rate <= 0) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(quote.date)) return null;
  if (!Number.isSafeInteger(amountMinor)) return null;
  const usd = (amountMinor / 100) * quote.rate;
  if (!Number.isFinite(usd)) return null;
  const [year, month, day] = quote.date.split("-").map(Number);
  const monthName = RATE_MONTHS[month - 1];
  if (!monthName || day < 1 || day > 31) return null;
  const formatted = usd.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `about ${formatted} USD (rate ${day} ${monthName} ${year})`;
}

export function validTimeZone(value: unknown) {
  if (typeof value !== "string") return null;
  const zone = value.trim();
  if (!zone || zone.length > 80) return null;
  try {
    Intl.DateTimeFormat("en", { timeZone: zone }).format(0);
    return zone;
  } catch {
    return null;
  }
}

export function savedTimeZone(attributesJson: string | null | undefined) {
  if (!attributesJson) return null;
  try {
    const parsed = JSON.parse(attributesJson) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    return validTimeZone(record.timeZone ?? record.timezone);
  } catch {
    return null;
  }
}

export function nextProjectAction(input: {
  status: ProjectStatus;
  viewer: "employer" | "seeker" | "visitor";
  applied: boolean;
  invitePending: boolean;
  applicantCount: number;
  viewerMarked: boolean;
  otherMarked: boolean;
  escrowStatus: EscrowStatus | null;
  paymentConfigured: boolean;
}) {
  if (input.status === "cancelled") return "This project was cancelled. Pay was not released.";
  if (input.escrowStatus === "refunded") return "This payment is recorded as refunded. The talent has not been paid.";
  if (input.status === "completed") return "Completed. The verified portfolio card is ready to share.";
  if (input.status === "open") {
    if (input.viewer === "employer") {
      return input.applicantCount > 0
        ? "Next: accept one applicant."
        : "Next: share this project. Waiting for applicants.";
    }
    if (input.viewer === "visitor") return "Next: sign in to apply.";
    if (input.invitePending) return "Next: accept the invitation. The business still pays before work starts.";
    if (input.applied) return "Next: waiting for the business to accept an applicant.";
    return "Next: apply.";
  }
  if (input.status === "accepted") {
    if (input.viewer === "employer") {
      if (!input.paymentConfigured) return "Next: payment is not configured. The talent has not been paid.";
      if (input.escrowStatus === "failed") return "Next: payment failed. Try Direct Connect again. The talent has not been paid.";
      if (input.escrowStatus === "held" || input.escrowStatus === "released") return "Next: open the workspace.";
      return "Next: pay the Direct Connect fee. Funds are held only after Direct Connect confirms the charge.";
    }
    return "Next: waiting for payment. Work is paid only after Direct Connect confirms the charge.";
  }
  if (!input.viewerMarked) return "Next: mark complete when the work is delivered. An outcome note is optional.";
  if (!input.otherMarked) return "Next: waiting for the other side to mark complete.";
  if (input.escrowStatus === "released") return "Next: payment is released.";
  if (!input.paymentConfigured) return "Payment is not configured. The talent has not been paid.";
  if (input.escrowStatus === "failed") return "Payment failed. The talent has not been paid.";
  return "Next: waiting for Direct Connect to confirm the same amount, currency, and reference.";
}

export function parseProjectMessage(value: unknown) {
  const body = text(value);
  if (!body) throw new Error("Enter a message.");
  if (body.length > 2000) throw new Error("Messages can be at most 2000 characters.");
  return body;
}

type Proof = "missing" | "mismatch" | "failed" | "success";

function proofMatches(input: FundsProofInput): Proof {
  const result = input.providerResult;
  if (!result) return "missing";
  const currency = result.currency.trim().toUpperCase();
  const expectedCurrency = input.expectedCurrency.trim().toUpperCase();
  const referenceOk = input.expectedReference.length > 0 && result.reference === input.expectedReference;
  const amountOk = Number.isSafeInteger(result.amountMinor)
    && result.amountMinor === input.expectedAmountMinor
    && input.expectedAmountMinor >= 100;
  const currencyOk = /^[A-Z]{3}$/.test(expectedCurrency) && currency === expectedCurrency;
  if (!referenceOk || !amountOk || !currencyOk) return "mismatch";
  return result.status === "success" ? "success" : "failed";
}

function unchangedHold(input: FundsProofInput, reason: string, escrowStatus: EscrowStatus = input.escrowStatus, projectStatus: ProjectStatus = input.projectStatus): HoldDecision {
  return {
    projectStatus,
    escrowStatus,
    held: false,
    releasePayment: false,
    createPortfolio: false,
    reason,
  };
}

export function holdProjectFunds(input: FundsProofInput): HoldDecision {
  if (input.escrowStatus === "refunded") {
    return unchangedHold(input, "This payment is recorded as refunded. The talent has not been paid.");
  }
  if (input.projectStatus === "completed" || input.escrowStatus === "released") {
    return unchangedHold(input, "Payment release is a separate step. Holding funds does not add a portfolio item.");
  }
  const proof = proofMatches(input);
  if (proof === "missing") return unchangedHold(input, "Direct Connect has not confirmed this payment.");
  if (proof === "mismatch") return unchangedHold(input, MISMATCH);
  if (proof === "failed") return unchangedHold(input, "Direct Connect reported this payment as failed. The talent has not been paid.", "failed");
  if (input.projectStatus === "cancelled") {
    return {
      projectStatus: "cancelled",
      escrowStatus: "held",
      held: input.escrowStatus !== "held",
      releasePayment: false,
      createPortfolio: false,
      reason: "Payment is held. A cancelled project does not release pay or add a portfolio item.",
    };
  }
  if (input.projectStatus !== "accepted" && input.projectStatus !== "in_progress") {
    return unchangedHold(input, "Accept a talent before holding funds.");
  }
  if (input.escrowStatus === "held" && input.projectStatus === "in_progress") {
    return unchangedHold(input, "Funds are already held.");
  }
  return {
    projectStatus: "in_progress",
    escrowStatus: "held",
    held: true,
    releasePayment: false,
    createPortfolio: false,
    reason: "Direct Connect confirmed the payment. Funds are held until both sides mark the project complete.",
  };
}

function refuseSettlement(input: SettlementInput, reason: string, escrowStatus: EscrowStatus = input.escrowStatus, projectStatus: ProjectStatus = input.projectStatus): SettlementDecision {
  return {
    projectStatus,
    escrowStatus,
    releasePayment: false,
    createPortfolio: false,
    reason,
  };
}

export function settleProject(input: SettlementInput): SettlementDecision {
  if (input.escrowStatus === "refunded") {
    return refuseSettlement(input, "This payment is recorded as refunded. The talent has not been paid.");
  }
  if (input.projectStatus === "cancelled") {
    return refuseSettlement(input, "This project was cancelled. Pay was not released and no portfolio item was added.");
  }
  if (input.projectStatus === "completed") {
    return refuseSettlement(
      input,
      input.escrowStatus === "released"
        ? "This project is already completed and payment is already released."
        : "This project is not paid. Payment was not released.",
    );
  }
  if (input.projectStatus !== "accepted" && input.projectStatus !== "in_progress") {
    return refuseSettlement(input, "Accept a talent before completing this project.");
  }
  if (!input.employerMarked || !input.seekerMarked) {
    return refuseSettlement(input, BOTH_MARKS);
  }
  const proof = proofMatches(input);
  if (proof === "missing") return refuseSettlement(input, UNCONFIRMED);
  if (proof === "mismatch") return refuseSettlement(input, MISMATCH);
  if (proof === "failed") {
    return refuseSettlement(input, "Direct Connect reported this payment as failed. The talent has not been paid.", "failed");
  }
  return {
    projectStatus: "completed",
    escrowStatus: "released",
    releasePayment: true,
    createPortfolio: true,
    reason: "Both sides marked the project complete and Direct Connect confirmed the payment.",
  };
}

export type VerifiedWork = {
  skills: string[];
  completed: boolean;
  released: boolean;
  revoked?: boolean;
};

export function verifiedSkillGraph(work: VerifiedWork[]) {
  const counts = new Map<string, { skill: string; count: number }>();
  for (const item of work) {
    if (!item.completed || !item.released || item.revoked) continue;
    const seen = new Set<string>();
    for (const raw of item.skills) {
      const skill = raw.trim();
      const key = skill.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const current = counts.get(key);
      if (current) current.count += 1;
      else counts.set(key, { skill, count: 1 });
    }
  }
  return [...counts.values()].sort((left, right) => right.count - left.count || left.skill.localeCompare(right.skill));
}

export function skillGraphLine(skill: string, count: number) {
  const safe = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  const noun = safe === 1 ? "verified project" : "verified projects";
  return `${skill} – ${safe} ${noun}`;
}

export function matchesVerifiedSkill(work: VerifiedWork[], skill: string) {
  const wanted = skill.trim().toLowerCase();
  if (!wanted) return true;
  return verifiedSkillGraph(work).some((item) => item.skill.toLowerCase() === wanted);
}

export type CountedReview = {
  outcomeQuality: number;
  communication: number;
  reliability: number;
  completed: boolean;
  released: boolean;
  moderated?: boolean;
};

function reviewScore(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

export function reviewAggregate(reviews: CountedReview[]) {
  const counted = reviews.filter((review) => (
    review.completed
    && review.released
    && !review.moderated
    && reviewScore(review.outcomeQuality)
    && reviewScore(review.communication)
    && reviewScore(review.reliability)
  ));
  if (counted.length === 0) {
    return {
      average: null as number | null,
      count: 0,
      outcomeQuality: null as number | null,
      communication: null as number | null,
      reliability: null as number | null,
    };
  }
  const mean = (pick: (review: CountedReview) => number) => counted.reduce((sum, review) => sum + pick(review), 0) / counted.length;
  const outcomeQuality = mean((review) => review.outcomeQuality);
  const communication = mean((review) => review.communication);
  const reliability = mean((review) => review.reliability);
  return {
    average: (outcomeQuality + communication + reliability) / 3,
    count: counted.length,
    outcomeQuality,
    communication,
    reliability,
  };
}

export type AwardInput = {
  sampleTitle: string;
  sampleSummary: string;
  hasCv: boolean;
  skillFit: string[];
  paidDirectConnect: boolean;
  kycStatus?: string;
  requireCv?: boolean;
};

export function awardGaps(input: AwardInput) {
  void input.kycStatus;
  const gaps: string[] = [];
  if (!hasSampleProject(input.sampleTitle, input.sampleSummary)) gaps.push("sample project");
  if (input.requireCv !== false && !input.hasCv) gaps.push("CV");
  if (!hasSkillFit(input.skillFit)) gaps.push("three skill points");
  if (!input.paidDirectConnect) gaps.push("paid Direct Connect");
  return gaps;
}

export function awardRefusal(gaps: string[]) {
  if (gaps.length === 0) return null;
  const list = gaps.length === 1 ? gaps[0] : `${gaps.slice(0, -1).join(", ")} and ${gaps[gaps.length - 1]}`;
  return `This person cannot be awarded yet. Missing: ${list}.`;
}

export function canAward(input: AwardInput) {
  const gaps = awardGaps(input);
  return { allowed: gaps.length === 0, gaps, message: awardRefusal(gaps) };
}

export function projectDepositMinor(agreedMinor: number) {
  if (!Number.isSafeInteger(agreedMinor) || agreedMinor < 1) return 0;
  return Math.floor(agreedMinor / 10);
}

export function depositIsReleasable(done: number, total: number) {
  if (!Number.isInteger(done) || !Number.isInteger(total) || total < 1 || done < 0) return false;
  return done / total >= 0.3;
}

export const DEFAULT_MILESTONE_TITLES = ["Kickoff", "First Delivery", "Final Delivery"] as const;
export const MILESTONE_STATUSES = ["pending", "active", "done"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export function milestoneStatusLabel(status: string) {
  if (status === "active") return "In progress";
  if (status === "done") return "Done";
  return "Not started";
}

export function parseMilestoneTitle(value: unknown) {
  const title = text(value);
  if (title.length < 2 || title.length > 80) throw new Error("Enter a milestone name between 2 and 80 characters.");
  return title;
}

export function parseMilestoneStatus(value: unknown): MilestoneStatus {
  const status = text(value);
  if ((MILESTONE_STATUSES as readonly string[]).includes(status)) return status as MilestoneStatus;
  throw new Error("Choose a milestone status.");
}

export function parseReviewScore(value: unknown, label: string) {
  const raw = typeof value === "number" && Number.isInteger(value) ? String(value) : text(value);
  if (!/^[1-5]$/.test(raw)) throw new Error(`${label} must be a score from 1 to 5.`);
  return Number(raw);
}

export function parseReviewComment(value: unknown) {
  if (value == null || value === "") return "";
  if (typeof value !== "string") throw new Error("Keep the comment as text.");
  const comment = value.trim().replace(/\s+/g, " ");
  if (comment.length > 280) throw new Error("Keep the comment to 280 characters.");
  return comment;
}

export function completionReason(decision: SettlementDecision, configured: boolean) {
  if (decision.releasePayment || decision.createPortfolio) return decision.reason;
  if (!configured && decision.reason === UNCONFIRMED) {
    return "Payment is not configured. The talent has not been paid, and no portfolio item was added.";
  }
  return decision.reason;
}
