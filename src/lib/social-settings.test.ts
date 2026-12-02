import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeSocialLink,
  parseSocialLinksInput,
} from "./social-settings.ts";

test("social handles create safe links for the selected platform", () => {
  assert.equal(normalizeSocialLink("x", "@raccoon"), "https://x.com/raccoon");
  assert.equal(normalizeSocialLink("tiktok", "raccoon.inc"), "https://tiktok.com/@raccoon.inc");
  assert.equal(normalizeSocialLink("linkedin", "https://www.linkedin.com/company/raccoon/?tracking=1"), "https://linkedin.com/company/raccoon");
  assert.equal(normalizeSocialLink("whatsapp", "+1 (555) 123-4567"), "https://wa.me/15551234567");
  assert.equal(normalizeSocialLink("whatsapp", "https://wa.me/15551234567"), "https://wa.me/15551234567");
});

test("social links reject unsafe protocols, credentials, and mismatched hosts", () => {
  assert.equal(normalizeSocialLink("x", "javascript:alert(1)"), null);
  assert.equal(normalizeSocialLink("x", "https://evil.example/raccoon"), null);
  assert.equal(normalizeSocialLink("instagram", "https://user:pass@instagram.com/raccoon"), null);
  assert.equal(normalizeSocialLink("threads", "bad handle"), null);
  assert.equal(parseSocialLinksInput({ x: "@raccoon" }), null);
});

test("legacy social settings without WhatsApp remain readable", () => {
  const previousSettings = {
    x: "https://x.com/raccoon",
    facebook: "",
    instagram: "",
    linkedin: "",
    tiktok: "",
    threads: "",
  };
  assert.equal(parseSocialLinksInput(previousSettings)?.whatsapp, "");
});
