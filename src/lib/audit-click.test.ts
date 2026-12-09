import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeClick, sanitizeView } from "./audit-click.ts";

test("click traces keep the page and visible control without secrets or query data", () => {
  assert.deepEqual(sanitizeClick({ path: "/jobs/designer?token=secret", label: " Apply now " }), {
    path: "/jobs/designer",
    label: "Apply now",
    kind: "click",
  });
  assert.deepEqual(sanitizeView({ path: "/seeker?fee=1" }), { path: "/seeker", label: "/seeker", kind: "view" });
  assert.equal(sanitizeView({ path: "https://evil.example" }), null);
  assert.equal(sanitizeClick({ path: "https://evil.example", label: "Apply" }), null);
  assert.equal(sanitizeClick({ path: "/login", label: "Password" }), null);
  assert.equal(sanitizeClick({ path: "/pay/mpesa", label: "M-Pesa PIN" }), null);
  assert.equal(sanitizeClick({ path: "/pay/mpesa", label: "x".repeat(81) }), null);
});
