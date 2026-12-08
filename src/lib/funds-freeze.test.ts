import assert from "node:assert/strict";
import test from "node:test";
import { fundsAreFrozen, withFundsFrozen } from "./funds-freeze.ts";

test("freezing funds keeps the other account attributes", () => {
  const saved = withFundsFrozen(JSON.stringify({ timeZone: "Europe/London", escrowMoney: { send: { rail: "paypal" } } }), true);
  const parsed = JSON.parse(saved) as { timeZone: string; fundsFrozen: boolean; escrowMoney: { send: { rail: string } } };
  assert.equal(parsed.timeZone, "Europe/London");
  assert.equal(parsed.escrowMoney.send.rail, "paypal");
  assert.equal(fundsAreFrozen(saved), true);
  assert.equal(fundsAreFrozen(withFundsFrozen(saved, false)), false);
  assert.equal(fundsAreFrozen(""), false);
  assert.equal(fundsAreFrozen("{"), false);
});
