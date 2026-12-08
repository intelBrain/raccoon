import assert from "node:assert/strict";
import test from "node:test";
import { letterPreview, parseCoverLetterTemplate, sameLetterName } from "./cover-letter.ts";

test("a cover letter keeps its name and text", () => {
  const letter = parseCoverLetterTemplate({
    name: "  Product   design  ",
    body: "  I have shipped hiring tools used by real teams.  ",
  });
  assert.equal(letter.name, "Product design");
  assert.equal(letter.body, "I have shipped hiring tools used by real teams.");
  assert.equal(sameLetterName(letter.name, "product design"), true);
});

test("short names and short letters are rejected", () => {
  assert.throws(() => parseCoverLetterTemplate({ name: "A", body: "This letter is long enough to save." }), /2 to 60/);
  assert.throws(() => parseCoverLetterTemplate({ name: "Design", body: "Too short" }), /at least 20/);
  assert.equal(letterPreview("a".repeat(180)), `${"a".repeat(137)}...`);
});
