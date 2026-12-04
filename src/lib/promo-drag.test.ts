import assert from "node:assert/strict";
import test from "node:test";
import {
  PROMO_DRAG_HOLD_MS,
  armPromoHold,
  beginPromoHold,
  finishPromoDrag,
  movePromoPointer,
  parsePromoOffset,
  promoPointerStartsDrag,
  reclampedOffset,
  serializePromoOffset,
} from "./promo-drag.ts";

const card = {
  pointerId: 1,
  originX: 180,
  originY: 640,
  startOffsetX: 0,
  startOffsetY: 0,
  startLeft: 120,
  startTop: 560,
  cardWidth: 300,
  cardHeight: 180,
};

test("promo drag waits through a short hold before a press becomes a drag", () => {
  assert.ok(PROMO_DRAG_HOLD_MS >= 180 && PROMO_DRAG_HOLD_MS <= 250);
  assert.equal(promoPointerStartsDrag({ button: 0, isPrimary: true, onInteractiveControl: false }), true);
  assert.equal(promoPointerStartsDrag({ button: 2, isPrimary: true, onInteractiveControl: false }), false);
  assert.equal(promoPointerStartsDrag({ button: 0, isPrimary: false, onInteractiveControl: false }), false);
  assert.equal(promoPointerStartsDrag({ button: 0, isPrimary: true, onInteractiveControl: true }), false);
});

test("moving before the hold ends cancels the drag so a tap still clicks", () => {
  const holding = beginPromoHold(card);
  const cancelled = movePromoPointer(holding, { x: 210, y: 640, viewportWidth: 1200, viewportHeight: 800 });
  assert.equal(cancelled.cancel, true);
  assert.equal(finishPromoDrag(holding).suppressClick, false);
  assert.equal(finishPromoDrag(armPromoHold(holding)).suppressClick, false);
});

test("after the hold, dragging moves the card and keeps it inside the viewport", () => {
  const armed = armPromoHold(beginPromoHold(card));
  const nudged = movePromoPointer(armed, { x: 184, y: 644, viewportWidth: 1200, viewportHeight: 800 });
  assert.equal(nudged.cancel, false);
  assert.equal(nudged.session.phase, "armed");

  const inside = movePromoPointer(armed, { x: 220, y: 600, viewportWidth: 1200, viewportHeight: 800 });
  assert.equal(inside.session.phase, "dragging");
  assert.equal(inside.session.offset.x, 40);
  assert.equal(inside.session.offset.y, -40);

  const dragged = movePromoPointer(armed, { x: 40, y: 20, viewportWidth: 1200, viewportHeight: 800 });
  assert.equal(dragged.session.phase, "dragging");
  assert.equal(dragged.session.moved, true);
  assert.equal(dragged.session.offset.x, 8 - 120);
  assert.equal(dragged.session.offset.y, 8 - 560);

  const finished = finishPromoDrag(dragged.session);
  assert.equal(finished.suppressClick, true);
  assert.deepEqual(finished.persist, dragged.session.offset);

  const stored = parsePromoOffset(serializePromoOffset(dragged.session.offset));
  assert.deepEqual(stored, dragged.session.offset);
});

test("a dragged card is pulled back on screen when the viewport shrinks", () => {
  const adjusted = reclampedOffset({
    offset: { x: -80, y: 40 },
    rectLeft: -40,
    rectTop: 900,
    cardWidth: 300,
    cardHeight: 180,
    viewportWidth: 360,
    viewportHeight: 640,
  });
  assert.equal(adjusted.x, -80 + (8 - -40));
  assert.equal(adjusted.y, 40 + (452 - 900));
  assert.equal(parsePromoOffset("nope"), null);
  assert.equal(parsePromoOffset(JSON.stringify({ x: 9000, y: 0 })), null);
});
