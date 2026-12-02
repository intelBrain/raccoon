import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultBlackNovemberPromo,
  isBlackNovemberActive,
  parseBlackNovemberInput,
  parseBlackNovemberPayload,
} from "./promo-settings.ts";

test("Black November defaults to the requested 15-day $30 to $19.99 offer", () => {
  const now = new Date("2026-11-01T12:00:00.000Z");
  const promo = defaultBlackNovemberPromo(now);
  assert.equal(promo.originalPriceMinor, 3000);
  assert.equal(promo.discountedPriceMinor, 1999);
  assert.equal(new Date(promo.expiresAt).getTime() - now.getTime(), 15 * 24 * 60 * 60 * 1000);
  assert.equal(isBlackNovemberActive(promo, now), true);
  assert.equal(isBlackNovemberActive(promo, new Date(promo.expiresAt)), false);
});

test("administrator promo edits validate prices, content, and bounded future expiration", () => {
  const now = new Date("2026-11-01T12:00:00.000Z");
  const valid = {
    enabled: true,
    title: "Black November",
    message: "Save on a direct connection.",
    originalPrice: "30.00",
    discountedPrice: "19.99",
    expiresAt: "2026-11-16T12:00:00.000Z",
  };
  assert.equal(parseBlackNovemberInput(valid, now)?.discountedPriceMinor, 1999);
  assert.equal(parseBlackNovemberInput({ ...valid, discountedPrice: "30.00" }, now), null);
  assert.equal(parseBlackNovemberInput({ ...valid, expiresAt: "2027-02-01T00:00:00.000Z" }, now), null);
  assert.equal(parseBlackNovemberInput({ ...valid, originalPrice: "1.999" }, now), null);
  assert.equal(parseBlackNovemberPayload(JSON.stringify({
    title: "Black November",
    message: "Save on a direct connection.",
    originalPriceMinor: 3000,
    discountedPriceMinor: 1999,
    expiresAt: "2026-11-16T12:00:00.000Z",
  }), true, now).currency, "USD");
});
