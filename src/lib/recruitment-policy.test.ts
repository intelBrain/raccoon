import assert from "node:assert/strict";
import test from "node:test";
import { advanceApplicationStage, isRecruitmentTaskKind, stageForRecruitmentTask } from "./recruitment-policy.ts";

test("recruitment tasks map to supported hiring milestones", () => {
  assert.equal(isRecruitmentTaskKind("interview"), true);
  assert.equal(isRecruitmentTaskKind("code_of_conduct"), true);
  assert.equal(isRecruitmentTaskKind("unknown"), false);
  assert.equal(stageForRecruitmentTask("interview"), "interview_invited");
  assert.equal(stageForRecruitmentTask("document"), "documents");
  assert.equal(stageForRecruitmentTask("contract"), "contract");
});

test("automatic task updates advance but never regress or reopen a final application", () => {
  assert.equal(advanceApplicationStage("shortlisted", "interview_invited"), "interview_invited");
  assert.equal(advanceApplicationStage("documents", "interview_invited"), "documents");
  assert.equal(advanceApplicationStage("hired", "documents"), "hired");
  assert.equal(advanceApplicationStage("rejected", "interview_invited"), "rejected");
});
