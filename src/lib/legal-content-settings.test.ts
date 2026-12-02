import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SITE_FAQS,
  LEGAL_DOCUMENTS,
  parseLegalDocumentInput,
  parsePublishedLegalDocument,
  parseSiteFaqs,
} from "./legal-content-settings.ts";

const validDocument = {
  slug: "privacy",
  title: "Privacy policy",
  introduction: "This policy explains how personal information is handled by Raccoon.",
  effectiveDate: "2026-12-02",
  sections: [{ title: "Information", body: "We use personal information to provide the service." }],
};

test("legal department content accepts valid documents and rejects malformed sections", () => {
  assert.equal(parseLegalDocumentInput(validDocument)?.slug, "privacy");
  assert.equal(parseLegalDocumentInput({ ...validDocument, slug: "not-a-policy" }), null);
  assert.equal(parseLegalDocumentInput({ ...validDocument, effectiveDate: "2026-02-31" }), null);
  assert.equal(parseLegalDocumentInput({ ...validDocument, sections: [] }), null);
  assert.equal(parsePublishedLegalDocument(JSON.stringify({ ...validDocument, publishedAt: "2026-12-02T10:00:00.000Z" }))?.title, "Privacy policy");
});

test("legal document inventory includes each public legal and trust page", () => {
  assert.deepEqual(LEGAL_DOCUMENTS.map((document) => document.slug), [
    "privacy",
    "terms",
    "aml-compliance",
    "cookie-policy",
    "acceptable-use",
    "risk-disclosure",
    "direct-connect-policy",
    "code-of-conduct",
    "verification-badges",
  ]);
});

test("FAQ content is bounded and default FAQs remain editable", () => {
  assert.equal(parseSiteFaqs(DEFAULT_SITE_FAQS)?.length, 4);
  assert.equal(parseSiteFaqs([{ question: "Short?", answer: "This answer is long enough to look plausible but the question is too short." }]), null);
  assert.equal(parseSiteFaqs([]), null);
});
