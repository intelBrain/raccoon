import assert from "node:assert/strict";
import test from "node:test";
import { completionSignal, contextualNudge, isGalleryOutcome, verifiedProjectLabel } from "./delivery.ts";

test("the public gallery keeps cards with a real outcome", () => {
  assert.equal(isGalleryOutcome("Short note."), false);
  assert.equal(isGalleryOutcome("   "), false);
  assert.equal(isGalleryOutcome("The launch page went live with the new checkout, and the business accepted the result."), true);
});

test("the completion signal counts paid work and does not invent a streak", () => {
  assert.equal(completionSignal(0, 2), "");
  assert.equal(completionSignal(2, 0), "Every finished project here was paid.");
  assert.equal(completionSignal(2, 1), "2 of 3 accepted projects were finished and paid.");
  assert.equal(verifiedProjectLabel(1), "1 verified project");
  assert.equal(verifiedProjectLabel(3), "3 verified projects");
});

test("a nudge points at one next action", () => {
  assert.equal(contextualNudge({ pendingInviteHref: null, firstCardHref: null, verifiedCards: 0 }), null);
  assert.deepEqual(
    contextualNudge({ pendingInviteHref: "/seeker", firstCardHref: "/portfolio/card/ready", verifiedCards: 1 }),
    { href: "/seeker", text: "A team invited you. Accept to join the workspace." },
  );
  assert.equal(contextualNudge({ pendingInviteHref: null, firstCardHref: "/portfolio/card/ready", verifiedCards: 2 }), null);
  assert.match(contextualNudge({ pendingInviteHref: null, firstCardHref: "/portfolio/card/ready", verifiedCards: 1 })?.text ?? "", /first Outcome Card/);
});
