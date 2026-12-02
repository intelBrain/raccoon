import assert from "node:assert/strict";
import test from "node:test";
import {
  departmentForInboxAddress,
  signInboundEmailBody,
  verifyInboundEmailSignature,
} from "./inbound-email.ts";

test("inbound email signature is valid only for a recent, unmodified payload", () => {
  const timestamp = "1760000000";
  const now = Number(timestamp) * 1000;
  const body = '{"to":"finance@raccoon.com"}';
  const signature = signInboundEmailBody(body, timestamp, "a-secure-test-secret-with-more-than-32-bytes");

  assert.equal(verifyInboundEmailSignature(body, timestamp, signature, "a-secure-test-secret-with-more-than-32-bytes", now), true);
  assert.equal(verifyInboundEmailSignature(`${body} `, timestamp, signature, "a-secure-test-secret-with-more-than-32-bytes", now), false);
  assert.equal(verifyInboundEmailSignature(body, timestamp, signature, "a-secure-test-secret-with-more-than-32-bytes", now + 300_001), false);
  assert.equal(verifyInboundEmailSignature(body, timestamp, signature, "short", now), false);
});

test("inbound addresses map only configured Raccoon department aliases", () => {
  assert.equal(departmentForInboxAddress("FINANCE@raccoon.com", "raccoon.com"), "finance");
  assert.equal(departmentForInboxAddress("support@raccoon.com", "raccoon.com"), "it");
  assert.equal(departmentForInboxAddress("finance@elsewhere.com", "raccoon.com"), null);
  assert.equal(departmentForInboxAddress("unknown@raccoon.com", "raccoon.com"), null);
});
