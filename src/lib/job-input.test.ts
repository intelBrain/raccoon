import assert from "node:assert/strict";
import test from "node:test";
import { parseJobInput } from "./job-input.ts";
import { parseCsvJobs } from "./jobs.ts";

const validJob = {
  title: "Customer Success Engineer",
  descriptionMd: "Help customers resolve product questions and build a successful long-term workflow.",
  location: "Nairobi, KE",
  skills: "Support, Communication",
  salaryMin: "0",
  salaryMax: "320000",
  currency: "KES",
  responseHours: "48",
};

test("job input validates and preserves zero salary and supported role details", () => {
  const parsed = parseJobInput({ ...validJob, benefits: "Health cover, Annual leave" });
  assert.equal(parsed.salaryMin, 0);
  assert.equal(parsed.salaryMax, 320000);
  assert.deepEqual(parsed.benefits, ["Health cover", "Annual leave"]);
  assert.equal(parsed.currency, "KES");
});

test("job input rejects invalid salary, currency, and incomplete descriptions", () => {
  assert.throws(() => parseJobInput({ ...validJob, salaryMin: "400000", salaryMax: "320000" }), /Check the job title/);
  assert.throws(() => parseJobInput({ ...validJob, salaryMin: "1.5" }), /valid salary range/);
  assert.throws(() => parseJobInput({ ...validJob, currency: "FAKE" }), /Check the job title/);
  assert.throws(() => parseJobInput({ ...validJob, descriptionMd: "Too short" }), /Check the job title/);
  const kept = parseJobInput({ ...validJob, descriptionMd: "Help customers" }, "USD", { minDescription: 2 });
  assert.equal(kept.descriptionMd, "Help customers");
});

test("source listings require safe HTTPS links and LinkedIn jobs must be remote", () => {
  const linkedinJob = parseJobInput({ ...validJob, remote: "remote", sourceUrl: "https://www.linkedin.com/jobs/view/123" });
  assert.equal(linkedinJob.source, "linkedin");
  assert.equal(linkedinJob.sourceUrl, "https://www.linkedin.com/jobs/view/123");
  assert.throws(() => parseJobInput({ ...validJob, remote: "onsite", sourceUrl: "https://linkedin.com/jobs/view/123" }), /must be remote/);
  assert.throws(() => parseJobInput({ ...validJob, sourceUrl: "http://example.com/job" }), /HTTPS/);
  assert.throws(() => parseJobInput({ ...validJob, sourceUrl: "https://user:pass@example.com/job" }), /cannot contain credentials/);
});

test("CSV import parses quoted commas and validates every row before returning", () => {
  const csv = [
    "title,location,description,skills,salaryMin,salaryMax,currency,jobType,remote,experience,benefits",
    'Support Engineer,"Nairobi, KE","Resolve customer issues, document outcomes, and improve support workflows.",SQL|Node,200000,320000,KES,full-time,hybrid,junior,"Health cover|Annual leave"',
  ].join("\n");
  const [job] = parseCsvJobs(csv);
  assert.equal(job.location, "Nairobi, KE");
  assert.equal(job.descriptionMd, "Resolve customer issues, document outcomes, and improve support workflows.");
  assert.deepEqual(job.skills, ["SQL", "Node"]);
  assert.deepEqual(job.benefits, ["Health cover", "Annual leave"]);
  assert.equal(job.salaryMin, 200000);
  assert.throws(() => parseCsvJobs(`${csv}\nBad row,Nairobi,Short,`, "KES"), /CSV row 3/);
  assert.throws(() => parseCsvJobs("title,location,description,skills\nSupport,Nairobi,\"unclosed,SQL"), /unclosed quoted field/);
});
