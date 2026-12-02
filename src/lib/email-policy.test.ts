import assert from "node:assert/strict";
import test from "node:test";
import { isValidEmail, normalizeEmail } from "./email-policy.ts";

test("email validation accepts common and international domain addresses", () => {
  assert.equal(normalizeEmail("  Jane.Doe+jobs@Example.COM  "), "jane.doe+jobs@example.com");
  assert.equal(normalizeEmail("team@bücher.example"), "team@xn--bcher-kva.example");
  assert.equal(isValidEmail("support@raccoon.local"), true);
});

test("email validation rejects malformed addresses and invalid domain labels", () => {
  for (const address of ["", "name", "a@@example.com", ".name@example.com", "name..tag@example.com", "name@-example.com", "name@example", "name @example.com"]) {
    assert.equal(isValidEmail(address), false, address);
  }
  assert.equal(normalizeEmail(`${"a".repeat(65)}@example.com`), null);
});
