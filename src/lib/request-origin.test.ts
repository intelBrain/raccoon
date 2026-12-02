import assert from "node:assert/strict";
import test from "node:test";
import { internalRedirectPath } from "./internal-redirect.ts";
import { hasSameOriginHeaders } from "./same-origin.ts";

test("internal redirects retain a safe path and query", () => {
  assert.equal(internalRedirectPath("/admin?updated=1"), "/admin?updated=1");
});

test("internal redirects reject external destinations", () => {
  assert.throws(() => internalRedirectPath("//example.com/path"), /internal path/);
  assert.throws(() => internalRedirectPath("https://example.com/path"), /internal path/);
});

test("same-origin checks use the incoming host behind a reverse proxy", () => {
  assert.equal(hasSameOriginHeaders({
    host: "localhost:3000",
    origin: "http://localhost:3000",
    forwardedProtocol: null,
    protocol: "http:",
  }), true);
});

test("same-origin checks reject a different host and honor forwarded HTTPS", () => {
  assert.equal(hasSameOriginHeaders({
    host: "localhost:3000",
    origin: "http://attacker.example",
    forwardedProtocol: null,
    protocol: "http:",
  }), false);

  assert.equal(hasSameOriginHeaders({
    host: "raccoon.example",
    origin: "https://raccoon.example",
    forwardedProtocol: "https",
    protocol: "http:",
  }), true);
});

test("same-origin checks reject malformed origins and allow clients without Origin", () => {
  assert.equal(hasSameOriginHeaders({
    host: "localhost:3000",
    origin: "not-an-origin",
    forwardedProtocol: null,
    protocol: "http:",
  }), false);
  assert.equal(hasSameOriginHeaders({
    host: "localhost:3000",
    origin: null,
    forwardedProtocol: null,
    protocol: "http:",
  }), true);
});
