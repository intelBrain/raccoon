import assert from "node:assert/strict";
import test from "node:test";
import { matchScore } from "./matching.ts";
import { matchingSkillNames } from "./project-loop.ts";
import { SKILL_CATALOG_SIZE, SKILL_CORES, isCatalogSkill, parseChosenSkills, searchSkills } from "./skill-catalog.ts";

test("the skill catalog contains one million skills", () => {
  assert.equal(SKILL_CATALOG_SIZE, 1_000_000);
  assert.equal(new Set(SKILL_CORES).size, SKILL_CORES.length);
});

test("search returns catalog skills and selection stops at 20", () => {
  const found = searchSkills("python");
  assert.ok(found.includes("Python"));
  assert.ok(searchSkills("economics").includes("Economics"));
  assert.ok(found.every(isCatalogSkill));
  const twenty = SKILL_CORES.slice(0, 20);
  assert.deepEqual(parseChosenSkills(twenty), twenty);
  assert.throws(() => parseChosenSkills(SKILL_CORES.slice(0, 21)), /at most 20/);
  assert.throws(() => parseChosenSkills(["Not a real skill"]), /from the list/);
  assert.deepEqual(parseChosenSkills(["Not a real skill"], ["Not a real skill"]), ["Not a real skill"]);
  const contextual = matchScore(["Python · startups"], ["Python"], "");
  const exact = matchScore(["Python"], ["Python"], "");
  assert.equal(contextual, exact);
  assert.deepEqual(matchingSkillNames(["Python"], ["Python · startups", "Excel"]), ["Python"]);
  assert.deepEqual(matchingSkillNames(["Python", "SQL"], ["Python", "SQL"]), ["Python", "SQL"]);
});
