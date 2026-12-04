export const PROMO_DRAG_HOLD_MS = 220;
export const PROMO_DRAG_SLOP_PX = 8;
export const PROMO_DRAG_MARGIN_PX = 8;
export const PROMO_POSITION_STORAGE_KEY = "jobline.promo-card.offset";

const MAX_STORED_OFFSET = 4000;

export type PromoOffset = { x: number; y: number };

export type PromoDragPhase = "holding" | "armed" | "dragging";

export type PromoDragSession = {
  phase: PromoDragPhase;
  pointerId: number;
  originX: number;
  originY: number;
  startOffsetX: number;
  startOffsetY: number;
  startLeft: number;
  startTop: number;
  cardWidth: number;
  cardHeight: number;
  offset: PromoOffset;
  moved: boolean;
};

export function promoPointerStartsDrag(input: {
  button: number;
  isPrimary: boolean;
  onInteractiveControl: boolean;
}) {
  return input.isPrimary && input.button === 0 && !input.onInteractiveControl;
}

export function beginPromoHold(input: {
  pointerId: number;
  originX: number;
  originY: number;
  startOffsetX: number;
  startOffsetY: number;
  startLeft: number;
  startTop: number;
  cardWidth: number;
  cardHeight: number;
}): PromoDragSession {
  return {
    phase: "holding",
    pointerId: input.pointerId,
    originX: input.originX,
    originY: input.originY,
    startOffsetX: input.startOffsetX,
    startOffsetY: input.startOffsetY,
    startLeft: input.startLeft,
    startTop: input.startTop,
    cardWidth: input.cardWidth,
    cardHeight: input.cardHeight,
    offset: { x: input.startOffsetX, y: input.startOffsetY },
    moved: false,
  };
}

export function armPromoHold(session: PromoDragSession): PromoDragSession {
  if (session.phase !== "holding") return session;
  return { ...session, phase: "armed" };
}

export function pointerPastSlop(originX: number, originY: number, x: number, y: number, slop = PROMO_DRAG_SLOP_PX) {
  return Math.hypot(x - originX, y - originY) > slop;
}

export function clampCardPosition(
  left: number,
  top: number,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = PROMO_DRAG_MARGIN_PX,
) {
  return {
    left: clampAxis(left, width, viewportWidth, margin),
    top: clampAxis(top, height, viewportHeight, margin),
  };
}

function clampAxis(value: number, size: number, viewport: number, margin: number) {
  const max = viewport - size - margin;
  if (!Number.isFinite(value) || !Number.isFinite(size) || !Number.isFinite(viewport)) return margin;
  if (max <= margin) return margin;
  return Math.min(Math.max(value, margin), max);
}

export function movePromoPointer(
  session: PromoDragSession,
  point: { x: number; y: number; viewportWidth: number; viewportHeight: number },
): { session: PromoDragSession; cancel: boolean } {
  const past = pointerPastSlop(session.originX, session.originY, point.x, point.y);
  if (session.phase === "holding") return { session, cancel: past };
  if (session.phase === "armed" && !past) return { session, cancel: false };
  const proposedLeft = session.startLeft + (point.x - session.originX);
  const proposedTop = session.startTop + (point.y - session.originY);
  const clamped = clampCardPosition(
    proposedLeft,
    proposedTop,
    session.cardWidth,
    session.cardHeight,
    point.viewportWidth,
    point.viewportHeight,
  );
  return {
    cancel: false,
    session: {
      ...session,
      phase: "dragging",
      moved: true,
      offset: {
        x: session.startOffsetX + (clamped.left - session.startLeft),
        y: session.startOffsetY + (clamped.top - session.startTop),
      },
    },
  };
}

export function finishPromoDrag(session: PromoDragSession | null): { suppressClick: boolean; persist: PromoOffset | null } {
  if (!session || session.phase !== "dragging" || !session.moved) {
    return { suppressClick: false, persist: null };
  }
  return { suppressClick: true, persist: session.offset };
}

export function reclampedOffset(input: {
  offset: PromoOffset;
  rectLeft: number;
  rectTop: number;
  cardWidth: number;
  cardHeight: number;
  viewportWidth: number;
  viewportHeight: number;
}): PromoOffset {
  const clamped = clampCardPosition(
    input.rectLeft,
    input.rectTop,
    input.cardWidth,
    input.cardHeight,
    input.viewportWidth,
    input.viewportHeight,
  );
  return {
    x: input.offset.x + (clamped.left - input.rectLeft),
    y: input.offset.y + (clamped.top - input.rectTop),
  };
}

export function parsePromoOffset(value: string | null | undefined): PromoOffset | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  if (!isStoredOffset(record.x) || !isStoredOffset(record.y)) return null;
  return { x: record.x, y: record.y };
}

function isStoredOffset(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= MAX_STORED_OFFSET;
}

export function serializePromoOffset(offset: PromoOffset) {
  return JSON.stringify({
    x: Math.round(offset.x * 100) / 100,
    y: Math.round(offset.y * 100) / 100,
  });
}
