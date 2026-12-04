import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_HOMEPAGE_HEADER,
  HOMEPAGE_HEADER_MAX_LENGTH,
  parseHomepageHeader,
  readHomepageHeader,
  resolveHomepageHeader,
} from "./homepage-header.ts";

test("empty homepage header override uses the default sentence", () => {
  assert.equal(DEFAULT_HOMEPAGE_HEADER, "Succeeding in International Remote Work");
  for (const value of ["", "   ", "\n\t", null, { text: "  \n" }]) {
    const parsed = parseHomepageHeader(value);
    assert.ok(parsed);
    assert.equal(parsed.text, null);
    assert.equal(parsed.style, "regular");
    assert.equal(parsed.size, "medium");
    assert.equal(parsed.alignment, "left");
    assert.equal(resolveHomepageHeader(parsed), "Succeeding in International Remote Work");
  }
  assert.equal(
    resolveHomepageHeader({ text: "succeeding in INTERNATIONAL remote work", style: "italic", size: "large", alignment: "center" }),
    "succeeding in INTERNATIONAL remote work",
  );
});

test("homepage header strips control characters and rejects text that is too long", () => {
  const parsed = parseHomepageHeader("Succeeding\nin\tremote\u0000work");
  assert.ok(parsed);
  assert.equal(parsed.text, "Succeeding in remote work");
  assert.equal(resolveHomepageHeader(parsed), "Succeeding in remote work");

  const exact = "a".repeat(HOMEPAGE_HEADER_MAX_LENGTH);
  assert.deepEqual(parseHomepageHeader(`  ${exact}  `), { text: exact, style: "regular", size: "medium", alignment: "left" });
  assert.equal(parseHomepageHeader(`${exact}b`), null);
  assert.equal(parseHomepageHeader("<b>Hello</b>"), null);
  assert.equal(parseHomepageHeader(12), null);
});

test("homepage header defaults to regular and medium when style or size is missing", () => {
  assert.deepEqual(parseHomepageHeader("Succeeding in International Remote Work"), {
    text: "Succeeding in International Remote Work",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Keep This Case" }), {
    text: "Keep This Case",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Hello", style: "", size: "" }), {
    text: "Hello",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Hello", style: null, size: null }), {
    text: "Hello",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
  assert.deepEqual(readHomepageHeader(JSON.stringify({ text: "Keep This Case" })), {
    text: "Keep This Case",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
  assert.deepEqual(readHomepageHeader(null), { text: null, style: "regular", size: "medium", alignment: "left" });
});

test("homepage header accepts italic and a listed size", () => {
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", style: "italic", size: "large" }), {
    text: "Remote work",
    style: "italic",
    size: "large",
    alignment: "left",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", style: "Italic", size: "Extra large" }), {
    text: "Remote work",
    style: "italic",
    size: "extra-large",
    alignment: "left",
  });
  for (const size of ["small", "medium", "large", "extra-large"] as const) {
    const parsed = parseHomepageHeader({ text: "Remote work", style: "regular", size });
    assert.ok(parsed);
    assert.equal(parsed.size, size);
    assert.equal(parsed.style, "regular");
    assert.equal(parsed.alignment, "left");
  }
  assert.deepEqual(parseHomepageHeader({ text: "   ", style: "italic", size: "small" }), {
    text: null,
    style: "italic",
    size: "small",
    alignment: "left",
  });
});

test("unknown homepage header style and size fall back and HTML is rejected", () => {
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    style: "oblique",
    size: "48px",
  }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    style: "font-style: italic",
    size: "text-6xl",
    css: "font-size: 9rem",
  }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    style: "2.25rem",
    size: "100px",
  }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
  assert.equal(parseHomepageHeader({ text: "<i>Hello</i>", style: "italic", size: "small" }), null);
  assert.equal(parseHomepageHeader("<em>Hello</em>"), null);
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    style: "<i>italic</i>",
    size: "<b>large</b>",
  }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
});

test("homepage header alignment defaults to left and accepts center or right", () => {
  assert.equal(parseHomepageHeader({ text: "Remote work" })?.alignment, "left");
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", alignment: "center" }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "center",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", style: "Italic", size: "Large", alignment: "Right" }), {
    text: "Remote work",
    style: "italic",
    size: "large",
    alignment: "right",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Keep This Case", alignment: "Center" }), {
    text: "Keep This Case",
    style: "regular",
    size: "medium",
    alignment: "center",
  });
  for (const alignment of ["left", "center", "right"] as const) {
    const parsed = parseHomepageHeader({ text: "Remote work", style: "regular", size: "medium", alignment });
    assert.ok(parsed);
    assert.equal(parsed.alignment, alignment);
    assert.equal(parsed.style, "regular");
    assert.equal(parsed.size, "medium");
  }
});

test("unknown homepage header alignment falls back to left", () => {
  for (const alignment of ["justify", "text-align: center", "text-align:right", "start", "end", "centre", "48px", "", "  ", null, 12]) {
    const parsed = parseHomepageHeader({ text: "Remote work", alignment });
    assert.ok(parsed);
    assert.equal(parsed.text, "Remote work");
    assert.equal(parsed.alignment, "left");
    assert.equal(parsed.style, "regular");
    assert.equal(parsed.size, "medium");
  }
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    style: "italic",
    size: "extra-large",
    alignment: "justify",
    css: "text-align: justify",
  }), {
    text: "Remote work",
    style: "italic",
    size: "extra-large",
    alignment: "left",
  });
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    alignment: "<b>center</b>",
  }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
  });
});
