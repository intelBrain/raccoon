import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_DIRECT_CONNECT_FEE_MINOR,
  parseDirectConnectFee,
} from "./direct-connect-fee-policy.ts";

test("the default Direct Connect fee is thirty US dollars", () => {
  assert.equal(DEFAULT_DIRECT_CONNECT_FEE_MINOR, 3000);
});

test("parses bounded fee amounts to exact minor currency units", () => {
  assert.equal(parseDirectConnectFee("45"), 4500);
  assert.equal(parseDirectConnectFee("45.5"), 4550);
  assert.equal(parseDirectConnectFee("45.55"), 4555);
  assert.equal(parseDirectConnectFee("4.99"), null);
  assert.equal(parseDirectConnectFee("10000.01"), null);
  assert.equal(parseDirectConnectFee("1e2"), null);
});
