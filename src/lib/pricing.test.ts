import assert from "node:assert/strict";
import test from "node:test";
import { quoteConnection } from "./pricing.ts";

test("pro tier is cheaper than free", () => {
  const free = quoteConnection({
    seniority: "mid",
    location: "KE",
    demand: "medium",
    userTier: "free",
    currency: "USD",
  });
  const pro = quoteConnection({
    seniority: "mid",
    location: "KE",
    demand: "medium",
    userTier: "pro",
    currency: "USD",
  });
  assert.ok(pro.totalMinor < free.totalMinor);
  assert.ok(pro.totalMinor >= 500);
});

test("the configured base fee is used as the basis for the quote", () => {
  const quote = quoteConnection({
    seniority: "mid",
    location: "remote",
    demand: "medium",
    userTier: "free",
    currency: "USD",
    baseFeeMinor: 4500,
  });
  assert.equal(quote.base, 4500);
  assert.equal(quote.totalMinor, 4500);
});

test("executive roles cost more than intern", () => {
  const intern = quoteConnection({
    seniority: "intern",
    location: "US",
    demand: "low",
    userTier: "free",
    currency: "USD",
  });
  const exec = quoteConnection({
    seniority: "executive",
    location: "US",
    demand: "high",
    userTier: "free",
    currency: "USD",
  });
  assert.ok(exec.totalMinor > intern.totalMinor);
});

test("the active Black November USD offer caps the fee at $19.99 and reconciles line items", () => {
  const promo = {
    enabled: true,
    title: "Black November",
    message: "Save on a direct connection.",
    originalPriceMinor: 3000,
    discountedPriceMinor: 1999,
    currency: "USD" as const,
    expiresAt: "2099-12-01T00:00:00.000Z",
  };
  const quote = quoteConnection({
    seniority: "mid",
    location: "remote",
    demand: "medium",
    userTier: "free",
    currency: "USD",
    promo,
  });
  assert.equal(quote.base, 3000);
  assert.equal(quote.totalMinor, 1999);
  assert.equal(quote.lines.reduce((sum, line) => sum + line.amount, 0), quote.totalMinor);
  assert.equal(quote.lines.at(-1)?.label, "Black November discount");
});

test("the Black November offer expires and does not change non-USD pricing", () => {
  const promo = {
    enabled: true,
    title: "Black November",
    message: "Save on a direct connection.",
    originalPriceMinor: 3000,
    discountedPriceMinor: 1999,
    currency: "USD" as const,
    expiresAt: "2020-01-01T00:00:00.000Z",
  };
  const quote = quoteConnection({
    seniority: "mid",
    location: "remote",
    demand: "medium",
    userTier: "free",
    currency: "KES",
    promo,
  });
  assert.equal(quote.totalMinor, 3000);
});
