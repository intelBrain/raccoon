import assert from "node:assert/strict";
import test from "node:test";
import { getApplicationRequirements, isApplicationStage } from "./application-policy.ts";

test("application requires reviewed identity, a complete bio, uploaded CV, and a paid job connection", () => {
  assert.deepEqual(
    getApplicationRequirements({
      hasVerifiedIdentity: false,
      hasCompletedBio: false,
      hasUploadedCv: false,
      hasPaidConnection: false,
    }),
    ["identity", "bio", "cv", "connection"],
  );
  assert.deepEqual(
    getApplicationRequirements({
      hasVerifiedIdentity: true,
      hasCompletedBio: true,
      hasUploadedCv: true,
      hasPaidConnection: true,
    }),
    [],
  );
  assert.deepEqual(
    getApplicationRequirements({
      hasVerifiedIdentity: true,
      hasCompletedBio: true,
      hasUploadedCv: false,
      hasPaidConnection: true,
    }),
    ["cv"],
  );
});

test("application stages are restricted to the supported pipeline", () => {
  for (const stage of [
    "applied",
    "shortlisted",
    "interview_invited",
    "interviewed",
    "performance_review",
    "documents",
    "contract",
    "onboarding",
    "hired",
    "rejected",
  ]) {
    assert.equal(isApplicationStage(stage), true);
  }
  for (const stage of ["pending", "paid", "", null, 2]) {
    assert.equal(isApplicationStage(stage), false);
  }
});
