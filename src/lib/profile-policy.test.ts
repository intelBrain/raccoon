import assert from "node:assert/strict";
import test from "node:test";
import { hasCompletedBio, hasSkillFit, parseProfileSalary, parseSeekerProject, skillFitPoints } from "./profile-policy.ts";

test("a completed bio has at least 40 non-padding characters", () => {
  assert.equal(hasCompletedBio("x".repeat(39)), false);
  assert.equal(hasCompletedBio("x".repeat(40)), true);
  assert.equal(hasCompletedBio(`  ${"x".repeat(40)}  `), true);
  assert.equal(hasCompletedBio("   "), false);
});

test("three distinct skill points make education and experience optional", () => {
  const points = ["Shipped a billing API used by 40 teams", "Cut payroll close from 9 days to 2", "Led the incident review after the outage"];
  assert.equal(hasSkillFit(points), true);
  assert.equal(hasSkillFit(["too short", points[1], points[2]]), false);
  assert.equal(hasSkillFit([points[0], points[0], points[2]]), false);
  assert.deepEqual(skillFitPoints(["  short  ", ...points]), points);
});

test("a project needs a title, a specific summary, and an optional HTTPS link", () => {
  assert.equal(parseSeekerProject({ title: "", summary: "", link: "" }), null);
  assert.equal(parseSeekerProject({ title: "Pay", summary: "too short", link: "" }), undefined);
  assert.equal(parseSeekerProject({ title: "Pay", summary: "Reconciled failed card charges", link: "http://example.com" }), undefined);
  assert.deepEqual(parseSeekerProject({ title: "Pay", summary: "Reconciled failed card charges", link: "https://example.com/pay" }), {
    title: "Pay",
    summary: "Reconciled failed card charges",
    link: "https://example.com/pay",
  });
});

test("minimum salary distinguishes blank, zero, valid integers and invalid submissions", () => {
  for (const value of [null, "", "  "]) assert.equal(parseProfileSalary(value), null);
  assert.equal(parseProfileSalary("0"), 0);
  assert.equal(parseProfileSalary(" 55000 "), 55000);
  assert.equal(parseProfileSalary("2147483647"), 2147483647);
  for (const value of ["not a number", "-1", "12.5", "2147483648", "Infinity", new Blob()]) {
    assert.equal(parseProfileSalary(value), undefined);
  }
});
