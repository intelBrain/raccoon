import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_JOB_ALERTS,
  alertLabel,
  alertSignature,
  jobMatchesAlert,
  jobsSearchPath,
  parseAlertQuery,
  type AlertJob,
} from "./job-watch.ts";

const role: AlertJob = {
  title: "Product designer",
  description: "Shape the seeker workspace.",
  location: "Nairobi, Kenya",
  company: "Raccoon Studio",
  skills: ["Figma", "Research"],
  remote: "hybrid",
  experienceLevel: "mid",
  openToFirstProject: false,
};

test("an empty alert matches every open role", () => {
  const query = parseAlertQuery({});
  assert.ok(query);
  assert.equal(alertLabel(query), "Any new open role");
  assert.equal(jobMatchesAlert(role, query), true);
  assert.equal(jobsSearchPath(query), "/jobs");
});

test("alerts match role text, location, work style, and junior roles", () => {
  const design = parseAlertQuery({ q: " figma ", location: "nairobi", remote: "hybrid" });
  assert.ok(design);
  assert.equal(jobMatchesAlert(role, design), true);
  assert.equal(alertLabel(design), "figma · nairobi · hybrid");

  const remoteOnly = parseAlertQuery({ remote: "remote" });
  assert.ok(remoteOnly);
  assert.equal(jobMatchesAlert(role, remoteOnly), false);

  const junior = parseAlertQuery({ junior: "1" });
  assert.ok(junior);
  assert.equal(jobMatchesAlert(role, junior), false);
  assert.equal(jobMatchesAlert({ ...role, experienceLevel: "junior" }, junior), true);
  assert.equal(jobMatchesAlert({ ...role, openToFirstProject: true }, junior), true);
});

test("the same search is one alert, and unknown work styles are rejected", () => {
  const left = parseAlertQuery({ q: "Design", location: "Nairobi" });
  const right = parseAlertQuery({ q: " design ", location: "nairobi" });
  assert.ok(left && right);
  assert.equal(alertSignature(left), alertSignature(right));
  assert.equal(parseAlertQuery({ remote: "anywhere" }), null);
  assert.equal(parseAlertQuery(null), null);
  assert.equal(MAX_JOB_ALERTS, 8);
});

test("search links keep the filters that created the alert", () => {
  const query = parseAlertQuery({ q: "writer", remote: "remote", junior: true });
  assert.ok(query);
  assert.equal(jobsSearchPath(query, { alert: "saved" }), "/jobs?q=writer&remote=remote&junior=1&alert=saved");
});
