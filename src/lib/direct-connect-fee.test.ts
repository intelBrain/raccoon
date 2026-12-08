import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_DIRECT_CONNECT_FEE_MINOR,
  applicationBaseQuote,
  jobPayMinor,
  parseDirectConnectFee,
  projectDirectConnectQuote,
  successFeeQuote,
} from "./direct-connect-fee-policy.ts";

test("the default Direct Connect fee is thirty US dollars", () => {
  assert.equal(DEFAULT_DIRECT_CONNECT_FEE_MINOR, 3000);
});

test("an application charges the base fee, and the five percent is due on the amount paid", () => {
  const application = applicationBaseQuote(3000, "gbp");
  assert.equal(application?.currency, "GBP");
  assert.equal(application?.totalMinor, 3000);
  assert.equal(projectDirectConnectQuote(3000, 250_000, "USD")?.totalMinor, 3000);
  assert.equal(projectDirectConnectQuote(3000, -1, "USD"), null);
  const paid = jobPayMinor(180_000, 240_000);
  assert.equal(paid, 24_000_000);
  const success = successFeeQuote(paid ?? 0, "usd");
  assert.equal(success?.feeMinor, 1_200_000);
  assert.equal(successFeeQuote(100, "USD"), null);
  assert.equal(jobPayMinor(null, null), null);
});

test("parses bounded fee amounts to exact minor currency units", () => {
  assert.equal(parseDirectConnectFee("45"), 4500);
  assert.equal(parseDirectConnectFee("45.5"), 4550);
  assert.equal(parseDirectConnectFee("45.55"), 4555);
  assert.equal(parseDirectConnectFee("4.99"), null);
  assert.equal(parseDirectConnectFee("10000.01"), null);
  assert.equal(parseDirectConnectFee("1e2"), null);
});
