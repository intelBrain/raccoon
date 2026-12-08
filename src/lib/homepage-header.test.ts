import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_HOMEPAGE_COPY,
  DEFAULT_HOMEPAGE_HEADER,
  HOMEPAGE_COPY_FIELDS,
  HOMEPAGE_HEADER_COLOR_HEX,
  HOMEPAGE_HEADER_MAX_LENGTH,
  homepageHeaderColorHex,
  parseHomepageCopy,
  parseHomepageHeader,
  readHomepageCopy,
  readHomepageHeader,
  resolveHomepageCopy,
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
    assert.equal(parsed.color, "ivory");
    assert.equal(parsed.photoMotion, "playing");
    assert.equal(parsed.textMotion, "playing");
    assert.equal(resolveHomepageHeader(parsed), "Succeeding in International Remote Work");
  }
  assert.equal(
    resolveHomepageHeader({ text: "succeeding in INTERNATIONAL remote work", style: "italic", size: "large", alignment: "center", color: "ivory", photoMotion: "playing", textMotion: "playing" }),
    "succeeding in INTERNATIONAL remote work",
  );
});

test("homepage header strips control characters and rejects text that is too long", () => {
  const parsed = parseHomepageHeader("Succeeding\nin\tremote\u0000work");
  assert.ok(parsed);
  assert.equal(parsed.text, "Succeeding in remote work");
  assert.equal(resolveHomepageHeader(parsed), "Succeeding in remote work");

  const exact = "a".repeat(HOMEPAGE_HEADER_MAX_LENGTH);
  assert.deepEqual(parseHomepageHeader(`  ${exact}  `), { text: exact, style: "regular", size: "medium", alignment: "left", color: "ivory", photoMotion: "playing", textMotion: "playing" });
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
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Keep This Case" }), {
    text: "Keep This Case",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Hello", style: "", size: "" }), {
    text: "Hello",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Hello", style: null, size: null }), {
    text: "Hello",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(readHomepageHeader(JSON.stringify({ text: "Keep This Case" })), {
    text: "Keep This Case",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(readHomepageHeader(null), { text: null, style: "regular", size: "medium", alignment: "left", color: "ivory", photoMotion: "playing", textMotion: "playing" });
});

test("homepage header accepts italic and a listed size", () => {
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", style: "italic", size: "large" }), {
    text: "Remote work",
    style: "italic",
    size: "large",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", style: "Italic", size: "Extra large" }), {
    text: "Remote work",
    style: "italic",
    size: "extra-large",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  for (const size of ["small", "medium", "large", "extra-large"] as const) {
    const parsed = parseHomepageHeader({ text: "Remote work", style: "regular", size });
    assert.ok(parsed);
    assert.equal(parsed.size, size);
    assert.equal(parsed.style, "regular");
    assert.equal(parsed.alignment, "left");
    assert.equal(parsed.color, "ivory");
  }
  assert.deepEqual(parseHomepageHeader({ text: "   ", style: "italic", size: "small" }), {
    text: null,
    style: "italic",
    size: "small",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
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
    color: "ivory", photoMotion: "playing", textMotion: "playing",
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
    color: "ivory", photoMotion: "playing", textMotion: "playing",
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
    color: "ivory", photoMotion: "playing", textMotion: "playing",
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
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
});

test("homepage header alignment defaults to left and accepts center or right", () => {
  assert.equal(parseHomepageHeader({ text: "Remote work" })?.alignment, "left");
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", alignment: "center" }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "center",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", style: "Italic", size: "Large", alignment: "Right" }), {
    text: "Remote work",
    style: "italic",
    size: "large",
    alignment: "right",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Keep This Case", alignment: "Center" }), {
    text: "Keep This Case",
    style: "regular",
    size: "medium",
    alignment: "center",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  for (const alignment of ["left", "center", "right"] as const) {
    const parsed = parseHomepageHeader({ text: "Remote work", style: "regular", size: "medium", alignment });
    assert.ok(parsed);
    assert.equal(parsed.alignment, alignment);
    assert.equal(parsed.style, "regular");
    assert.equal(parsed.size, "medium");
    assert.equal(parsed.color, "ivory");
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
    assert.equal(parsed.color, "ivory");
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
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    alignment: "<b>center</b>",
  }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
});

test("homepage header colour defaults to ivory and accepts the light palette", () => {
  assert.equal(parseHomepageHeader({ text: "Remote work" })?.color, "ivory");
  assert.equal(homepageHeaderColorHex("ivory"), "#f7fbf8");
  assert.deepEqual(HOMEPAGE_HEADER_COLOR_HEX, {
    white: "#ffffff",
    ivory: "#f7fbf8",
    sand: "#f3e6c8",
    sky: "#d7ecff",
    mint: "#d9f5ea",
  });
  for (const [color, hex] of Object.entries(HOMEPAGE_HEADER_COLOR_HEX)) {
    const parsed = parseHomepageHeader({ text: "Remote work", color });
    assert.ok(parsed);
    assert.equal(parsed.color, color);
    assert.equal(homepageHeaderColorHex(parsed.color), hex);
    assert.equal(parsed.text, "Remote work");
    assert.equal(parsed.style, "regular");
    assert.equal(parsed.size, "medium");
    assert.equal(parsed.alignment, "left");
  }
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", color: "Ivory" }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
  assert.deepEqual(parseHomepageHeader({ text: "Remote work", style: "Italic", size: "Large", alignment: "Right", color: " Sky " }), {
    text: "Remote work",
    style: "italic",
    size: "large",
    alignment: "right",
    color: "sky",
    photoMotion: "playing",
    textMotion: "playing",
  });
  assert.deepEqual(parseHomepageHeader({ text: null, color: "MINT" }), {
    text: null,
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "mint",
    photoMotion: "playing",
    textMotion: "playing",
  });
});

test("unknown homepage header colour saves as ivory", () => {
  for (const color of [
    "#ffffff",
    "#FFFFFF",
    "#f7fbf8",
    "#000000",
    "red",
    "rgb(255, 255, 255)",
    "hsl(0 0% 100%)",
    "color: #ffffff",
    "color:#d7ecff",
    "font-color: white",
    "text-white",
    "ivory;",
    "white #ffffff",
    "  ",
    "",
    null,
    12,
    "<b>white</b>",
    "color:#ffffff;background:url(javascript:alert(1))",
  ]) {
    const parsed = parseHomepageHeader({ text: "Remote work", style: "italic", size: "small", alignment: "center", color });
    assert.ok(parsed);
    assert.equal(parsed.color, "ivory");
    assert.equal(homepageHeaderColorHex(parsed.color), "#f7fbf8");
    assert.equal(parsed.text, "Remote work");
    assert.equal(parsed.style, "italic");
    assert.equal(parsed.size, "small");
    assert.equal(parsed.alignment, "center");
  }
  assert.equal(homepageHeaderColorHex("#ffffff"), "#f7fbf8");
  assert.equal(homepageHeaderColorHex("color: red"), "#f7fbf8");
  assert.deepEqual(readHomepageHeader(JSON.stringify({
    text: "Remote work",
    color: "rgb(255,255,255)",
    css: "color:#ff0000",
  })), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory", photoMotion: "playing", textMotion: "playing",
  });
});

test("homepage header photo and text motion default to playing and accept still", () => {
  assert.equal(parseHomepageHeader({ text: "Remote work" })?.photoMotion, "playing");
  assert.equal(parseHomepageHeader({ text: "Remote work" })?.textMotion, "playing");
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    photoMotion: "still",
    textMotion: "Still",
  }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory",
    photoMotion: "still",
    textMotion: "still",
  });
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    style: "italic",
    size: "large",
    alignment: "center",
    color: "mint",
    photoMotion: "Playing",
    textMotion: "playing",
  }), {
    text: "Remote work",
    style: "italic",
    size: "large",
    alignment: "center",
    color: "mint",
    photoMotion: "playing",
    textMotion: "playing",
  });
  assert.deepEqual(readHomepageHeader(JSON.stringify({
    text: null,
    photoMotion: "still",
    textMotion: "still",
  })), {
    text: null,
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory",
    photoMotion: "still",
    textMotion: "still",
  });
});

test("unknown homepage header motion falls back to playing", () => {
  for (const photoMotion of ["bounce", "pause", "autoplay", "none", "css", "48px", "", "  ", null, 12, "<b>still</b>"]) {
    const parsed = parseHomepageHeader({ text: "Remote work", photoMotion, textMotion: "still" });
    assert.ok(parsed);
    assert.equal(parsed.photoMotion, "playing");
    assert.equal(parsed.textMotion, "still");
    assert.equal(parsed.style, "regular");
    assert.equal(parsed.size, "medium");
    assert.equal(parsed.alignment, "left");
    assert.equal(parsed.color, "ivory");
  }
  for (const textMotion of ["marquee", "wave", "animate", "opacity: 0", "hidden", "", null, "<i>playing</i>"]) {
    const parsed = parseHomepageHeader({ text: "Remote work", photoMotion: "still", textMotion });
    assert.ok(parsed);
    assert.equal(parsed.photoMotion, "still");
    assert.equal(parsed.textMotion, "playing");
  }
  assert.deepEqual(parseHomepageHeader({
    text: "Remote work",
    style: "oblique",
    size: "48px",
    alignment: "justify",
    color: "#ffffff",
    photoMotion: "slideshow",
    textMotion: "typewriter",
  }), {
    text: "Remote work",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory",
    photoMotion: "playing",
    textMotion: "playing",
  });
});

test("a custom promise line falls back when blank and keeps colour and motion defaults", () => {
  for (const [key, , max, fallback] of HOMEPAGE_COPY_FIELDS) {
    assert.equal(fallback.length > 0 && fallback.length <= max, true, key);
    assert.equal(/[<>]/.test(fallback), false, key);
    assert.equal(DEFAULT_HOMEPAGE_COPY[key], fallback);
  }
  assert.equal(DEFAULT_HOMEPAGE_COPY.promisePrimary, "Get real project work done");
  assert.equal(DEFAULT_HOMEPAGE_COPY.promiseSecondary, "Build verified skills and get paid");

  const payload = JSON.stringify({
    text: "   ",
    style: "oblique",
    size: "48px",
    alignment: "justify",
    color: "#ffffff",
    photoMotion: "slideshow",
    textMotion: "typewriter",
    copy: {
      promisePrimary: "Ship client work this week",
      promiseSecondary: "   ",
    },
  });
  const header = readHomepageHeader(payload);
  assert.equal(header.text, null);
  assert.equal(header.style, "regular");
  assert.equal(header.size, "medium");
  assert.equal(header.alignment, "left");
  assert.equal(header.color, "ivory");
  assert.equal(header.photoMotion, "playing");
  assert.equal(header.textMotion, "playing");
  assert.equal(homepageHeaderColorHex(header.color), "#f7fbf8");
  assert.equal(resolveHomepageHeader(header), "Succeeding in International Remote Work");

  const copy = readHomepageCopy(payload);
  assert.equal(copy.promisePrimary, "Ship client work this week");
  assert.equal(copy.promiseSecondary, null);
  const resolved = resolveHomepageCopy(copy);
  assert.equal(resolved.promisePrimary, "Ship client work this week");
  assert.equal(resolved.promiseSecondary, "Build verified skills and get paid");
  assert.equal(resolved.heroLead, DEFAULT_HOMEPAGE_COPY.heroLead);

  assert.equal(parseHomepageCopy({ copy: { promisePrimary: "<b>Get real project work done</b>" } }), null);
  assert.equal(parseHomepageCopy({ copy: { promisePrimary: "a".repeat(81) } }), null);
  const cleared = parseHomepageCopy({ copy: { promisePrimary: "", promiseSecondary: null } });
  assert.ok(cleared);
  assert.equal(resolveHomepageCopy(cleared).promisePrimary, "Get real project work done");
  assert.equal(resolveHomepageCopy(cleared).promiseSecondary, "Build verified skills and get paid");
  assert.deepEqual(parseHomepageHeader({
    text: "Keep This Case",
    copy: { promisePrimary: "Ship client work this week" },
    color: "rgb(255, 255, 255)",
    photoMotion: "pause",
    textMotion: "marquee",
  }), {
    text: "Keep This Case",
    style: "regular",
    size: "medium",
    alignment: "left",
    color: "ivory",
    photoMotion: "playing",
    textMotion: "playing",
  });
});
