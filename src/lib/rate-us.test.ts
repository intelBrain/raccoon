import assert from "node:assert/strict";
import test from "node:test";
import { inspectRating, ratingNeedsConcern } from "./rate-us.ts";

test("a rating needs one to five stars and a short comment", () => {
  const saved = inspectRating(5, "The workspace stayed easy to follow.");
  assert.equal("stars" in saved && saved.stars, 5);
  assert.equal("error" in inspectRating(6, "Long enough comment here."), true);
  assert.equal("error" in inspectRating(4, "Short"), true);
  assert.equal(ratingNeedsConcern(3), true);
  assert.equal(ratingNeedsConcern(4), false);
});
