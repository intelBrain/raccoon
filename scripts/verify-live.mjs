// Read-only smoke checks. No cookies, provider calls, or production writes.
import assert from "node:assert/strict";

const origin = new URL(process.argv[2] || "https://jobline-two.vercel.app").origin;
const departments = ["finance", "human-resources", "legal", "accounting", "it"];
const assets = new Set();
let failures = 0;
const get = (path) => fetch(new URL(path, origin), {
  redirect: "manual", signal: AbortSignal.timeout(20000),
});
async function check(label, run) {
  try { await run(); console.log(`PASS ${label}`); }
  catch (error) { failures++; console.error(`FAIL ${label}: ${error.message}`); }
}
async function page(path) {
  const res = await get(path);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<h1\b/i);
  assert.doesNotMatch(html, /<html[^>]+id="__next_error__"|NEXT_HTTP_ERROR_FALLBACK;500/i);
  for (const [, src] of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) {
    if (src.startsWith("/_next/static/")) assets.add(src.replaceAll("&amp;", "&"));
  }
}
await check("server + database", async () => {
  const res = await get("/api/health");
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, "ready");
});
for (const path of ["/", "/jobs", "/pricing", "/login", "/register", "/register?role=employer",
  "/terms", "/privacy", "/aml-compliance", "/cookie-policy", "/acceptable-use",
  "/risk-disclosure", "/direct-connect-policy", "/verification-badges", "/code-of-conduct"]) {
  await check(path, () => page(path));
}
await check("jobs API and published detail", async () => {
  const res = await get("/api/jobs");
  assert.equal(res.status, 200);
  const { jobs } = await res.json();
  assert.ok(Array.isArray(jobs));
  if (jobs.length) await page(`/jobs/${encodeURIComponent(jobs[0].slug)}`);
});
for (const path of ["/seeker", "/employer", "/admin", "/admin/departments",
  ...departments.map(d => `/admin/departments/${d}`)]) {
  await check(`${path} sign-in gate`, async () => {
    const res = await get(path);
    assert.ok([303, 307].includes(res.status), `unexpected ${res.status}`);
    const location = new URL(res.headers.get("location") || "/", origin);
    assert.equal(location.origin, origin);
    assert.equal(location.pathname, "/login");
  });
}
for (const d of departments) {
  await check(`${d} inbox authentication`, async () => {
    assert.equal((await get(`/api/admin/departments/${d}/inbox`)).status, 401);
  });
}
await check("browser JavaScript assets", async () => {
  assert.ok(assets.size > 0);
  for (const path of assets) {
    const res = await get(path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get("content-type") || "", /javascript/i);
    await res.body?.cancel();
  }
});
process.exitCode = failures ? 1 : 0;
