import assert from "node:assert/strict";
import test from "node:test";
import { rateLimitClientKey } from "./rate-limit-policy.ts";

test("rate limiting uses the proxy-appended client address, not a spoofed first entry", () => {
  assert.equal(rateLimitClientKey(new Headers({ "x-forwarded-for": "spoofed, 198.51.100.8" })), "198.51.100.8");
  assert.equal(rateLimitClientKey(new Headers({ "x-real-ip": "198.51.100.12", "x-forwarded-for": "spoofed" })), "198.51.100.12");
  assert.equal(rateLimitClientKey(new Headers()), "unknown");
});
