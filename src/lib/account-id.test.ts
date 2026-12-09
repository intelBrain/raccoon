import assert from "node:assert/strict";
import test from "node:test";
import { ACCOUNT_ALPHABET, createAccountCode, isAccountCode } from "./account-id.ts";

test("account IDs are 12 unambiguous cryptographic characters", () => {
  const codes = new Set<string>();
  const seen = new Map<string, number>();
  for (let index = 0; index < 400; index += 1) {
    const code = createAccountCode();
    assert.equal(isAccountCode(code), true);
    assert.equal(code.length, 12);
    assert.equal([...code].every((character) => ACCOUNT_ALPHABET.includes(character)), true);
    codes.add(code);
    for (const character of code) seen.set(character, (seen.get(character) ?? 0) + 1);
  }
  assert.equal(codes.size, 400);
  assert.ok(seen.size > 20);
});
