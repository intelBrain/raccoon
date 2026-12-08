import assert from "node:assert/strict";
import test from "node:test";
import {
  careerStageLabel,
  isJuniorRole,
  parseCareerStage,
  parseExperienceFit,
  parsePaymentSplit,
  parseTeamSize,
  pathwayProgress,
  preferFirstProjects,
} from "./pathways.ts";

test("career stage only accepts the three supported values", () => {
  assert.equal(parseCareerStage("student"), "student");
  assert.equal(parseCareerStage("early-career"), "early-career");
  assert.equal(parseCareerStage("professional"), "professional");
  assert.equal(parseCareerStage("intern"), null);
  assert.equal(parseCareerStage("student "), null);
  assert.equal(careerStageLabel("student"), "Student");
});

test("team size stays between 1 and 4 and solo projects do not split pay", () => {
  assert.equal(parseTeamSize("2"), 2);
  assert.equal(parseTeamSize("4"), 4);
  assert.equal(parseTeamSize("5"), 1);
  assert.equal(parseTeamSize("0"), 1);
  assert.equal(parseTeamSize("1.5"), 1);
  assert.equal(parsePaymentSplit("equal", 1), "leader");
  assert.equal(parsePaymentSplit("equal", 3), "equal");
  assert.equal(parsePaymentSplit("anything", 3), "leader");
});

test("first projects are preferred only for students and early career talent", () => {
  const items = [
    { id: "later", experienceFit: "any" },
    { id: "first", experienceFit: "first-project" },
  ];
  assert.deepEqual(preferFirstProjects(items, "student").map((item) => item.id), ["first", "later"]);
  assert.deepEqual(preferFirstProjects(items, "professional").map((item) => item.id), ["later", "first"]);
  assert.equal(parseExperienceFit("yes"), "first-project");
  assert.equal(parseExperienceFit("any"), "any");
  assert.equal(isJuniorRole({ openToFirstProject: false, experienceLevel: "junior" }), true);
  assert.equal(isJuniorRole({ openToFirstProject: true, experienceLevel: "senior" }), true);
  assert.equal(isJuniorRole({ openToFirstProject: false, experienceLevel: "mid" }), false);
});

test("the progress path stays honest before the first card", () => {
  const start = pathwayProgress({ projectsStarted: 0, verifiedCards: 0 });
  assert.equal(start.steps[0]?.done, false);
  assert.match(start.next, /Apply to a project/);
  const working = pathwayProgress({ projectsStarted: 1, verifiedCards: 0 });
  assert.equal(working.steps[0]?.done, true);
  assert.equal(working.steps[1]?.done, false);
  assert.match(working.next, /Outcome Card/);
  const one = pathwayProgress({ projectsStarted: 1, verifiedCards: 1 });
  assert.equal(one.steps[1]?.done, true);
  assert.equal(one.steps[2]?.done, false);
  const done = pathwayProgress({ projectsStarted: 2, verifiedCards: 2 });
  assert.equal(done.steps.every((step) => step.done), true);
});
