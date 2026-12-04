import assert from "node:assert/strict";
import test from "node:test";
import { isAccountVerified, isEligibleForSeekerVerification, isEmployerVerified } from "./verification-policy.ts";

test("seeker verification follows a sample project, CV, three skill points, and a paid Direct Connect", () => {
  const ready = { hasSampleProject: true, hasCv: true, hasSkillFit: true, hasPaidConnection: true };
  assert.equal(isEligibleForSeekerVerification(ready), true);
  assert.equal(isEligibleForSeekerVerification({ ...ready, hasPaidConnection: false }), false);
  assert.equal(isEligibleForSeekerVerification({ ...ready, hasCv: false }), false);
  assert.equal(isEligibleForSeekerVerification({ ...ready, hasSampleProject: false }), false);
  assert.equal(isEligibleForSeekerVerification({ ...ready, hasSkillFit: false }), false);
});

test("admins, ready seekers, and approved employers receive account badges", () => {
  assert.equal(isAccountVerified({ role: "admin" }), true);
  assert.equal(
    isAccountVerified({ role: "seeker", kycStatus: "unverified", seeker: { verifiedAt: new Date() } }),
    true,
  );
  assert.equal(
    isAccountVerified({ role: "seeker", kycStatus: "pending", seeker: { verifiedAt: new Date() } }),
    true,
  );
  assert.equal(
    isAccountVerified({ role: "seeker", kycStatus: "verified", seeker: { verifiedAt: null } }),
    false,
  );
  assert.equal(isAccountVerified({ role: "employer", kycStatus: "verified" }), true);
  assert.equal(isAccountVerified({ role: "employer", kycStatus: "pending" }), false);
});

test("an employer account is verified only after the automatic document check", () => {
  assert.equal(isEmployerVerified("verified"), true);
  assert.equal(isEmployerVerified("pending"), false);
  assert.equal(isEmployerVerified("rejected"), false);
  assert.equal(isEmployerVerified("unverified"), false);
});
