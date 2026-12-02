import assert from "node:assert/strict";
import test from "node:test";
import { otpCode } from "./crypto.ts";

test("one-time codes are six-digit numeric values", () => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = otpCode();
    assert.match(code, /^\d{6}$/);
    assert.ok(Number(code) >= 100000 && Number(code) < 1000000);
  }
});
