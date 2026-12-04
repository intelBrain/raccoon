import assert from "node:assert/strict";
import test from "node:test";
import { suggestJobs, type JobSuggestion } from "./job-suggestions.ts";

const jobs: JobSuggestion[] = [
  { title: "Remote accountant", company: "North", location: "London", slug: "remote-accountant", skills: "excel reconciliation" },
  { title: "Product designer", company: "Studio", location: "Nairobi", slug: "product-designer" },
  { title: "Support engineer", company: "Remote", location: "UK", slug: "support-engineer" },
];

test("job search suggests matches and still offers open roles when nothing matches", () => {
  assert.equal(suggestJobs(jobs, "des").suggestions[0]?.slug, "product-designer");
  assert.equal(suggestJobs(jobs, "excel").suggestions[0]?.slug, "remote-accountant");
  assert.equal(suggestJobs(jobs, "").suggestions.length, 3);
  assert.equal(suggestJobs(jobs, "").matched, true);
  const missed = suggestJobs(jobs, "zzzz");
  assert.equal(missed.matched, false);
  assert.deepEqual(missed.suggestions.map((job) => job.slug), jobs.map((job) => job.slug));
});

test("job search ranks title, then company, then skills, then location", () => {
  const ranked = suggestJobs([
    { title: "Analyst", company: "North", location: "Design City", slug: "analyst", skills: "excel" },
    { title: "Alpha", company: "North", location: "London", slug: "alpha", skills: "design" },
    { title: "Writer", company: "Design Co", location: "Berlin", slug: "writer", skills: "copy" },
    { title: "Design lead", company: "South", location: "Paris", slug: "design-lead", skills: "figma" },
  ], "design");
  assert.equal(ranked.matched, true);
  assert.deepEqual(ranked.suggestions.map((job) => job.slug), ["design-lead", "writer", "alpha", "analyst"]);
});
