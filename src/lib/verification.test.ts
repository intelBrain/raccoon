import assert from "node:assert/strict";
import test from "node:test";
import { isAccountVerified, isEligibleForSeekerVerification, isEmployerVerified } from "./verification-policy.ts";

test("seeker verification requires verified KYC and a paid connection", () => {
  assert.equal(isEligibleForSeekerVerification("verified", true), true);
  assert.equal(isEligibleForSeekerVerification("verified", false), false);
  assert.equal(isEligibleForSeekerVerification("pending", true), false);
  assert.equal(isEligibleForSeekerVerification("unverified", true), false);
});

test("admins, reviewed seekers, and approved employers receive account badges", () => {
  assert.equal(isAccountVerified({ role: "admin" }), true);
  assert.equal(
    isAccountVerified({ role: "seeker", kycStatus: "verified", seeker: { verifiedAt: new Date() } }),
    true,
  );
  assert.equal(
    isAccountVerified({ role: "seeker", kycStatus: "pending", seeker: { verifiedAt: new Date() } }),
    false,
  );
  assert.equal(
    isAccountVerified({ role: "seeker", kycStatus: "verified", seeker: { verifiedAt: null } }),
    false,
  );
  assert.equal(isAccountVerified({ role: "employer", kycStatus: "verified" }), true);
  assert.equal(isAccountVerified({ role: "employer", kycStatus: "pending" }), false);
});

test("employer verification requires HR-approved company documents", () => {
  assert.equal(isEmployerVerified("verified"), true);
  assert.equal(isEmployerVerified("pending"), false);
  assert.equal(isEmployerVerified("rejected"), false);
  assert.equal(isEmployerVerified("unverified"), false);
});
