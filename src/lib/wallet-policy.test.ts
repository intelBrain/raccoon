import assert from "node:assert/strict";
import test from "node:test";
import { isWalletBalanceReconciled } from "./wallet-policy.ts";

test("wallet value is spendable only when its ledger reconciles", () => {
  assert.equal(isWalletBalanceReconciled(0, 0), true);
  assert.equal(isWalletBalanceReconciled(5000, 5000), true);
  assert.equal(isWalletBalanceReconciled(5000, 0), false);
  assert.equal(isWalletBalanceReconciled(-1, -1), false);
});
