import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_FEEDBACK, inspectFeedbackPosts, readFeedbackPosts } from "./homepage-feedback.ts";

test("homepage feedback examples stay within five stars", () => {
  assert.equal(DEFAULT_FEEDBACK.length, 4);
  for (const post of DEFAULT_FEEDBACK) {
    assert.ok(post.stars >= 1 && post.stars <= 5);
    assert.doesNotMatch(post.quote, /paystack/i);
  }
});

test("feedback posts reject a payment company name and a sixth star", () => {
  const saved = inspectFeedbackPosts([{ name: "Amina", role: "talent", stars: 5, quote: "The workspace was clear." }]);
  assert.equal("posts" in saved && saved.posts[0]?.stars, 5);
  assert.equal("error" in inspectFeedbackPosts([{ name: "Amina", role: "talent", stars: 6, quote: "Clear." }]), true);
  assert.equal("error" in inspectFeedbackPosts([{ name: "Amina", role: "talent", stars: 5, quote: "Paid with Paystack." }]), true);
  assert.equal(readFeedbackPosts(JSON.stringify([{ name: "Amina", role: "business", stars: 4, quote: "We hired from the shortlist." }])).length, 1);
});
