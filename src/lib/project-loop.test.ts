import assert from "node:assert/strict";
import test from "node:test";
import { inspectProjectFile, projectFileSignatureMatches, projectFileType } from "./project-files.ts";
import {
  canAward,
  depositIsReleasable,
  projectDepositMinor,
  conversionCaption,
  holdProjectFunds,
  matchReason,
  nextProjectAction,
  parseOutcomeNote,
  parsePayRange,
  parsePreferredPay,
  parseProjectInput,
  paystackIsConfigured,
  portfolioOutcome,
  publicPortfolioCard,
  rankOpenProjects,
  reviewAggregate,
  savedTimeZone,
  settleProject,
  similarCompletedCount,
  skillGraphLine,
  verifiedSkillGraph,
  type ProviderConfirmation,
  type SettlementInput,
} from "./project-loop.ts";

const confirmed: ProviderConfirmation = {
  status: "success",
  amountMinor: 250000,
  currency: "gbp",
  reference: "prj_expected",
};

const ready: SettlementInput = {
  projectStatus: "in_progress",
  employerMarked: true,
  seekerMarked: true,
  escrowStatus: "held",
  expectedAmountMinor: 250000,
  expectedCurrency: "GBP",
  expectedReference: "prj_expected",
  providerResult: confirmed,
};

test("both marks are required before payment is released or a portfolio item is created", () => {
  const neither = settleProject({ ...ready, employerMarked: false, seekerMarked: false, providerResult: null });
  const employerOnly = settleProject({ ...ready, seekerMarked: false });
  const seekerOnly = settleProject({ ...ready, employerMarked: false });
  const heldOnly = holdProjectFunds(ready);
  for (const decision of [neither, employerOnly, seekerOnly, heldOnly]) {
    assert.equal(decision.releasePayment, false);
    assert.equal(decision.createPortfolio, false);
    assert.notEqual(decision.escrowStatus, "released");
    assert.notEqual(decision.projectStatus, "completed");
  }
  assert.equal(employerOnly.projectStatus, "in_progress");
  assert.equal(seekerOnly.reason.includes("Both"), true);
});

test("a missing or mismatched provider result does not release payment or create a portfolio item", () => {
  const missing = settleProject({ ...ready, providerResult: null });
  const wrongAmount = settleProject({ ...ready, providerResult: { ...confirmed, amountMinor: 249999 } });
  const wrongCurrency = settleProject({ ...ready, providerResult: { ...confirmed, currency: "USD" } });
  const wrongReference = settleProject({ ...ready, providerResult: { ...confirmed, reference: "prj_other" } });
  const emptyReference = settleProject({ ...ready, expectedReference: "" });
  const failed = settleProject({ ...ready, providerResult: { ...confirmed, status: "failed" } });
  for (const decision of [missing, wrongAmount, wrongCurrency, wrongReference, emptyReference, failed]) {
    assert.equal(decision.releasePayment, false);
    assert.equal(decision.createPortfolio, false);
    assert.notEqual(decision.projectStatus, "completed");
    assert.notEqual(decision.escrowStatus, "released");
  }
  assert.equal(missing.escrowStatus, "held");
  assert.equal(wrongAmount.escrowStatus, "held");
  assert.equal(failed.escrowStatus, "failed");
});

test("payment releases and a portfolio item is created only after both marks and a matching confirmation", () => {
  const decision = settleProject(ready);
  assert.equal(decision.releasePayment, true);
  assert.equal(decision.createPortfolio, true);
  assert.equal(decision.projectStatus, "completed");
  assert.equal(decision.escrowStatus, "released");
  const again = settleProject({ ...ready, projectStatus: "completed", escrowStatus: "released" });
  assert.equal(again.createPortfolio, false);
  assert.equal(again.releasePayment, false);
});

test("cancellation does not release pay or create a portfolio item", () => {
  const decision = settleProject({ ...ready, projectStatus: "cancelled" });
  assert.equal(decision.projectStatus, "cancelled");
  assert.equal(decision.releasePayment, false);
  assert.equal(decision.createPortfolio, false);
  const held = holdProjectFunds({ ...ready, projectStatus: "cancelled", escrowStatus: "awaiting_payment" });
  assert.equal(held.escrowStatus, "held");
  assert.equal(held.releasePayment, false);
  assert.equal(held.createPortfolio, false);
  assert.equal(held.projectStatus, "cancelled");
});

test("holding a matching payment does not mark the talent paid", () => {
  const decision = holdProjectFunds({ ...ready, projectStatus: "accepted", escrowStatus: "awaiting_payment" });
  assert.equal(decision.held, true);
  assert.equal(decision.projectStatus, "in_progress");
  assert.equal(decision.escrowStatus, "held");
  assert.equal(decision.releasePayment, false);
  assert.equal(decision.createPortfolio, false);
  const mismatch = holdProjectFunds({
    ...ready,
    projectStatus: "accepted",
    escrowStatus: "awaiting_payment",
    providerResult: { ...confirmed, amountMinor: 100 },
  });
  assert.equal(mismatch.held, false);
  assert.equal(mismatch.escrowStatus, "awaiting_payment");
  assert.equal(mismatch.createPortfolio, false);
});

test("a portfolio card is not public until payment is released", () => {
  const deliverables = "A five-page marketing site with a contact form.";
  const hiddenCases = [
    settleProject({ ...ready, providerResult: null }),
    settleProject({ ...ready, employerMarked: false }),
    settleProject({ ...ready, seekerMarked: false }),
    settleProject({ ...ready, providerResult: { ...confirmed, amountMinor: 1 } }),
    settleProject({ ...ready, projectStatus: "cancelled" }),
  ];
  for (const decision of hiddenCases) {
    assert.equal(publicPortfolioCard({
      ...decision,
      title: "Brand site",
      skills: ["Design"],
      deliverables,
      outcomeNotes: ["Shipped the site."],
    }), null);
  }
  const shown = publicPortfolioCard({
    ...settleProject(ready),
    title: "Brand site",
    skills: ["Design"],
    deliverables,
    outcomeNotes: ["Shipped the site."],
    completedAt: "2026-12-04T12:00:00.000Z",
  });
  assert.equal(shown?.badge, "Verified on Raccoon");
  assert.equal(shown?.outcome, "Shipped the site.");
  assert.deepEqual(Object.keys(shown ?? {}).sort(), ["badge", "completedAt", "outcome", "skills", "title"]);
  assert.equal(JSON.stringify(shown).includes("prj_"), false);
  assert.equal(JSON.stringify(shown).includes("250000"), false);
});

test("outcome notes are optional", () => {
  const deliverables = "A five-page marketing site with a contact form.";
  assert.equal(parseOutcomeNote(undefined), null);
  assert.equal(parseOutcomeNote(null), null);
  assert.equal(parseOutcomeNote(""), null);
  assert.equal(parseOutcomeNote("   "), null);
  assert.equal(portfolioOutcome(deliverables, [null, ""]), deliverables);
  assert.equal(portfolioOutcome(deliverables, ["Shipped the marketing site.", null]), "Shipped the marketing site.");
  const fromDeliverables = publicPortfolioCard({
    ...settleProject(ready),
    title: "Brand site",
    skills: ["Design"],
    deliverables,
    outcomeNotes: [],
  });
  assert.equal(fromDeliverables?.outcome, deliverables);
  assert.throws(() => parseOutcomeNote("x".repeat(281)), /280/);
});

test("match reasons do not claim a similar project when the count is zero", () => {
  const skillOnly = matchReason(["Python", "data"], 0);
  assert.equal(skillOnly, "Skill match · Python, data");
  assert.equal(/similar/i.test(skillOnly), false);
  assert.equal(/strong match/i.test(skillOnly), false);
  const open = matchReason([], 4);
  assert.equal(open, "Open to new talent");
  assert.equal(/similar|project/i.test(open), false);
  assert.equal(similarCompletedCount([["Python"], ["Python", "data"]], []), 0);
  assert.equal(matchReason(["Python"], 3), "Strong skill match · 3 similar projects completed");
  const ranked = rankOpenProjects([
    { id: "none", skills: ["Python"], createdAt: 9, similarCompleted: 0 },
    { id: "proven", skills: ["Python"], createdAt: 1, similarCompleted: 3 },
  ], ["Python"]);
  assert.deepEqual(ranked.map((item) => item.id), ["proven", "none"]);
  assert.equal(conversionCaption(10000, "GBP", null), null);
  assert.equal(conversionCaption(10000, "USD", { rate: 1.25, date: "2026-12-03" }), null);
  assert.equal(conversionCaption(10000, "GBP", { rate: 1.25, date: "2026-12-03" }), "about 125.00 USD (rate 3 Dec 2026)");
  assert.equal(conversionCaption(10000, "GBP", { rate: 0, date: "2026-12-03" }), null);
  assert.equal(savedTimeZone("{}"), null);
  assert.equal(savedTimeZone("{\"timeZone\":\"Europe/London\"}"), "Europe/London");
  assert.equal(savedTimeZone("{\"timeZone\":\"Not/AZone\"}"), null);
  const unpaid = nextProjectAction({
    status: "accepted",
    viewer: "employer",
    applied: false,
    invitePending: false,
    applicantCount: 1,
    viewerMarked: false,
    otherMarked: false,
    escrowStatus: "awaiting_payment",
    paymentConfigured: false,
  });
  assert.equal(unpaid.includes("not configured"), true);
  assert.equal(/has been paid/i.test(unpaid) && !/has not been paid/i.test(unpaid), false);
});

test("open projects stay ranked when the seeker has no skill filter", () => {
  const ranked = rankOpenProjects([
    { id: "older", skills: ["sql"], createdAt: 1 },
    { id: "newer", skills: ["design"], createdAt: 5 },
  ], []);
  assert.deepEqual(ranked.map((item) => item.id), ["newer", "older"]);
  const overlapped = rankOpenProjects([
    { id: "sql", skills: ["SQL"], createdAt: 9 },
    { id: "design", skills: ["Design", "Figma"], createdAt: 1 },
    { id: "partial", skills: ["design"], createdAt: 8 },
  ], ["Design", "Figma"]);
  assert.deepEqual(overlapped.map((item) => item.id), ["design", "partial", "sql"]);
});

test("project budgets stay in minor units and the currency the business entered", () => {
  const parsed = parseProjectInput({
    title: "Brand site",
    deliverables: "A five-page marketing site with a contact form.",
    skills: "Design, design, Writing",
    timeline: "3 weeks",
    budget: "1500.50",
    currency: "gbp",
    responseHours: "72",
  });
  assert.equal(parsed.budgetMinor, 150050);
  assert.equal(parsed.currency, "GBP");
  assert.deepEqual(parsed.skills, ["Design", "Writing"]);
  assert.equal(paystackIsConfigured(""), false);
  assert.equal(paystackIsConfigured("short-secret"), false);
  assert.equal(paystackIsConfigured("x".repeat(16)), true);
});

test("project pay is a range and a talent quote must sit inside it", () => {
  const range = parsePayRange("500", "1500.50");
  assert.deepEqual(range, { minMinor: 50000, maxMinor: 150050 });
  assert.equal(parsePreferredPay("800", range), 80000);
  assert.equal(parsePreferredPay("500", range), 50000);
  assert.equal(parsePreferredPay("1500.50", range), 150050);
  assert.equal(parsePreferredPay("900", null), null);
  assert.throws(() => parsePayRange("2000", "100"), /lowest pay/);
  assert.throws(() => parsePreferredPay("400", range), /inside the posted range/);
  assert.throws(() => parsePreferredPay("", range), /preferred pay/);
});

const awardReady = {
  sampleTitle: "Billing export",
  sampleSummary: "Built a monthly billing export for the finance team.",
  hasCv: true,
  skillFit: [
    "Shipped a billing export used every month",
    "Explained tradeoffs in writing to the team",
    "Kept the handover notes current for support",
  ],
  paidDirectConnect: true,
  kycStatus: "unverified",
};

test("no outcome card is created before payment release", () => {
  const deliverables = "A five-page marketing site with a contact form.";
  const held = publicPortfolioCard({
    releasePayment: false,
    createPortfolio: false,
    escrowStatus: "held",
    projectStatus: "in_progress",
    title: "Brand site",
    skills: ["Design"],
    deliverables,
    outcomeNotes: ["Shipped the site."],
  });
  const markedWithoutRelease = publicPortfolioCard({
    ...settleProject({ ...ready, providerResult: null }),
    title: "Brand site",
    skills: ["Design"],
    deliverables,
  });
  assert.equal(held, null);
  assert.equal(markedWithoutRelease, null);
  assert.equal(settleProject({ ...ready, providerResult: null }).createPortfolio, false);
});

test("skill counts come only from released completed projects", () => {
  const graph = verifiedSkillGraph([
    { skills: ["Machine Learning", "Python"], completed: true, released: true },
    { skills: ["machine learning"], completed: true, released: true },
    { skills: ["Machine Learning", "Machine Learning"], completed: true, released: true },
    { skills: ["Machine Learning"], completed: true, released: false },
    { skills: ["Design"], completed: false, released: true },
    { skills: ["Writing"], completed: false, released: false },
  ]);
  assert.deepEqual(graph, [
    { skill: "Machine Learning", count: 3 },
    { skill: "Python", count: 1 },
  ]);
  assert.equal(skillGraphLine("Machine Learning", 3), "Machine Learning – 3 verified projects");
  assert.equal(skillGraphLine("Python", 1), "Python – 1 verified project");
  assert.equal(graph.some((item) => item.skill === "Design" || item.skill === "Writing"), false);
});

test("a review does not affect the aggregate before release", () => {
  const before = reviewAggregate([
    { outcomeQuality: 5, communication: 5, reliability: 5, completed: true, released: false },
    { outcomeQuality: 1, communication: 1, reliability: 1, completed: false, released: true },
  ]);
  assert.equal(before.count, 0);
  assert.equal(before.average, null);
  const after = reviewAggregate([
    { outcomeQuality: 5, communication: 5, reliability: 5, completed: true, released: false },
    { outcomeQuality: 4, communication: 2, reliability: 3, completed: true, released: true },
  ]);
  assert.equal(after.count, 1);
  assert.equal(after.average, 3);
  assert.equal(after.outcomeQuality, 4);
});

test("award is refused without sample project, CV, 3 points, or a paid direct connect, and is allowed when all four exist even if kycStatus is not verified", () => {
  assert.equal(canAward(awardReady).allowed, true);
  assert.equal(canAward(awardReady).message, null);
  assert.equal(canAward({ ...awardReady, kycStatus: "pending" }).allowed, true);
  assert.equal(canAward({ ...awardReady, kycStatus: "rejected" }).allowed, true);
  assert.equal(canAward({ ...awardReady, kycStatus: "verified" }).allowed, true);
  const missingSample = canAward({ ...awardReady, sampleTitle: "", sampleSummary: "" });
  const missingCv = canAward({ ...awardReady, hasCv: false });
  const missingPoints = canAward({ ...awardReady, skillFit: ["only one point here"] });
  const missingConnect = canAward({ ...awardReady, paidDirectConnect: false });
  for (const decision of [missingSample, missingCv, missingPoints, missingConnect]) {
    assert.equal(decision.allowed, false);
    assert.equal(typeof decision.message, "string");
  }
  assert.match(missingSample.message ?? "", /sample project/);
  assert.match(missingCv.message ?? "", /CV/);
  assert.equal(canAward({ ...awardReady, hasCv: false, requireCv: false }).allowed, true);
  assert.match(missingPoints.message ?? "", /three skill points/);
  assert.match(missingConnect.message ?? "", /paid Direct Connect/);
  assert.doesNotMatch(missingConnect.message ?? "", /identity|kyc/i);
});

test("a project deposit is 10 percent and releases at 30 percent of the milestones", () => {
  assert.equal(projectDepositMinor(250000), 25000);
  assert.equal(projectDepositMinor(105), 10);
  assert.equal(projectDepositMinor(0), 0);
  assert.equal(depositIsReleasable(0, 3), false);
  assert.equal(depositIsReleasable(1, 3), true);
  assert.equal(depositIsReleasable(1, 4), false);
});

test("project files require a pdf, png, jpg, or docx signature", () => {
  assert.equal(projectFileType("brief.PDF")?.extension, ".pdf");
  assert.equal(projectFileType("photo.JPG")?.mimeType, "image/jpeg");
  assert.equal(projectFileType("notes.exe"), null);
  assert.equal(projectFileSignatureMatches(Buffer.from("%PDF-1.7"), ".pdf"), true);
  assert.equal(projectFileSignatureMatches(Buffer.from("hello"), ".pdf"), false);
  assert.equal(projectFileSignatureMatches(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ".png"), true);
  assert.equal(projectFileSignatureMatches(Buffer.from([0xff, 0xd8, 0xff, 0x00]), ".jpeg"), true);
  assert.equal(projectFileSignatureMatches(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]), ".docx"), true);
  assert.equal(projectFileSignatureMatches(Buffer.from("%PDF-1.7"), ".docx"), false);
  assert.equal(inspectProjectFile("scope.pdf", "application/pdf", 8, Buffer.from("%PDF-1.7")).mimeType, "application/pdf");
  assert.throws(() => inspectProjectFile("scope.pdf", "image/png", 8, Buffer.from("%PDF-1.7")), /does not match/);
});
