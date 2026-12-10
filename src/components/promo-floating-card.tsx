"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { BlackNovemberPromo } from "@/lib/promo-settings";
import { formatPrice } from "@/lib/promo-settings";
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
  type PromoDragSession,
  type PromoOffset,
} from "@/lib/promo-drag";

function isInteractiveControl(target: EventTarget | null) {
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  return Boolean(element?.closest("a, button, input, textarea, select, label"));
}

export function PromoFloatingCard({
  promo,
  storageKey,
  titleId,
  kicker,
  href,
  cta,
  stack = 0,
  tone = "november",
  rememberPosition = true,
  children,
}: {
  promo: BlackNovemberPromo;
  storageKey: string;
  titleId: string;
  kicker: string;
  href: string;
  cta: string;
  stack?: number;
  tone?: "november" | "christmas" | "january";
  rememberPosition?: boolean;
  children?: ReactNode;
}) {
  const cardRef = useRef<HTMLElement>(null);
  const sessionRef = useRef<PromoDragSession | null>(null);
  const offsetRef = useRef<PromoOffset>({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const stopTrackingRef = useRef<(() => void) | null>(null);
  const [offset, setOffset] = useState<PromoOffset>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const expiresAt = new Date(promo.expiresAt).getTime();
    const update = () => setRemainingMs(Math.max(0, expiresAt - Date.now()));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [promo.expiresAt]);

  useEffect(() => {
    const card = cardRef.current;
    let stored: PromoOffset | null = null;
    try {
      stored = parsePromoOffset(window.localStorage.getItem(storageKey));
    } catch {
      stored = null;
    }
    if (!card || !stored || !rememberPosition) return;
    const rect = card.getBoundingClientRect();
    const next = reclampedOffset({
      offset: stored,
      rectLeft: rect.left + stored.x,
      rectTop: rect.top + stored.y,
      cardWidth: rect.width,
      cardHeight: rect.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
    offsetRef.current = next;
    setOffset(next);
  }, [rememberPosition, storageKey]);

  useEffect(() => {
    function onResize() {
      const card = cardRef.current;
      if (!card) return;
      const rect = card.getBoundingClientRect();
      const next = reclampedOffset({
        offset: offsetRef.current,
        rectLeft: rect.left,
        rectTop: rect.top,
        cardWidth: rect.width,
        cardHeight: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      });
      if (next.x === offsetRef.current.x && next.y === offsetRef.current.y) return;
      offsetRef.current = next;
      setOffset(next);
      if (!rememberPosition) return;
      try {
        window.localStorage.setItem(storageKey, serializePromoOffset(next));
      } catch {
        // The offer still moves for this visit when storage is unavailable.
      }
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [rememberPosition, storageKey]);

  useEffect(() => () => {
    stopTrackingRef.current?.();
  }, []);

  function onPointerDown(event: React.PointerEvent<HTMLElement>) {
    if (sessionRef.current) return;
    if (!promoPointerStartsDrag({
      button: event.button,
      isPrimary: event.isPrimary,
      onInteractiveControl: isInteractiveControl(event.target),
    })) return;
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const pointerId = event.pointerId;
    sessionRef.current = beginPromoHold({
      pointerId,
      originX: event.clientX,
      originY: event.clientY,
      startOffsetX: offsetRef.current.x,
      startOffsetY: offsetRef.current.y,
      startLeft: rect.left,
      startTop: rect.top,
      cardWidth: rect.width,
      cardHeight: rect.height,
    });
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      const session = sessionRef.current;
      if (!session || session.pointerId !== pointerId || session.phase !== "holding") return;
      sessionRef.current = armPromoHold(session);
    }, PROMO_DRAG_HOLD_MS);

    const stopTracking = () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      if (stopTrackingRef.current === stopTracking) stopTrackingRef.current = null;
    };
    stopTrackingRef.current = stopTracking;
    const onPointerMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      const session = sessionRef.current;
      if (!session) return;
      const result = movePromoPointer(session, {
        x: move.clientX,
        y: move.clientY,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      });
      if (result.cancel) {
        sessionRef.current = null;
        stopTracking();
        return;
      }
      sessionRef.current = result.session;
      if (result.session.phase !== "dragging") return;
      if (!draggingRef.current) {
        draggingRef.current = true;
        setDragging(true);
        try {
          card.setPointerCapture(move.pointerId);
        } catch {
          // Capture can fail if the pointer was already released.
        }
      }
      offsetRef.current = result.session.offset;
      setOffset(result.session.offset);
    };
    const onPointerUp = (end: PointerEvent) => {
      if (end.pointerId !== pointerId) return;
      const session = sessionRef.current;
      sessionRef.current = null;
      draggingRef.current = false;
      setDragging(false);
      stopTracking();
      try {
        if (card.hasPointerCapture(end.pointerId)) card.releasePointerCapture(end.pointerId);
      } catch {
        // The pointer is already gone.
      }
      const outcome = finishPromoDrag(session);
      if (outcome.persist) {
        offsetRef.current = outcome.persist;
        if (rememberPosition) {
          try {
            window.localStorage.setItem(storageKey, serializePromoOffset(outcome.persist));
          } catch {
            // The offer still stays where it was dropped until the next visit.
          }
        }
      }
      if (!outcome.suppressClick) return;
      const stopClick = (click: MouseEvent) => {
        click.preventDefault();
        click.stopPropagation();
        window.removeEventListener("click", stopClick, true);
      };
      window.addEventListener("click", stopClick, true);
      window.setTimeout(() => window.removeEventListener("click", stopClick, true), 400);
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }

  const expired = remainingMs !== null && remainingMs <= 0;
  const remainingSeconds = remainingMs === null ? 0 : Math.floor(remainingMs / 1000);
  const days = Math.floor(remainingSeconds / 86_400);
  const hours = Math.floor((remainingSeconds % 86_400) / 3_600);
  const minutes = Math.floor((remainingSeconds % 3_600) / 60);
  const seconds = remainingSeconds % 60;

  if (dismissed) return null;

  return (
    <aside
      ref={cardRef}
      className={`black-november-card black-november-floating promo-tone-${tone}${dragging ? " is-dragging" : ""}`}
      style={{ "--promo-x": `${offset.x}px`, "--promo-y": `${offset.y}px`, "--promo-stack": stack } as React.CSSProperties}
      aria-labelledby={titleId}
      data-promo-drag="hold"
      draggable={false}
      onPointerDown={onPointerDown}
    >
      <div aria-hidden="true" className="black-november-glow black-november-glow-one" />
      <div aria-hidden="true" className="black-november-glow black-november-glow-two" />
      {children}
      <div className="black-november-content">
        <div className="black-november-handle">
          <span className="black-november-grip" aria-hidden="true" />
          <span className="sr-only">Hold and drag to move this offer</span>
        </div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="black-november-kicker">{kicker}</p>
            <h2 id={titleId} className="black-november-title">{promo.title}</h2>
          </div>
          <button
            type="button"
            className="black-november-dismiss"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss promotional offer"
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <p className="black-november-message">{promo.message}</p>
        <div className="black-november-offer-row">
          <div className="min-w-0">
            {expired ? (
              <p className="font-semibold text-amber-100">Offer ended</p>
            ) : (
              <>
                <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-white/65">Direct Connect · USD</p>
                <p className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-xs text-white/55 line-through">${formatPrice(promo.originalPriceMinor)}</span>
                  <strong className="text-2xl font-bold tracking-tight text-amber-100">${formatPrice(promo.discountedPriceMinor)}</strong>
                </p>
              </>
            )}
          </div>
          <div className="shrink-0">
            <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-white/65">Time left</p>
            <div className="mt-1.5 flex gap-1" role="timer" aria-label={expired ? "Offer expired" : "Time remaining on the promotional offer"}>
              {remainingMs === null ? (
                <span className="text-xs text-white/75">Starting…</span>
              ) : expired ? (
                <span className="font-semibold text-amber-100">Expired</span>
              ) : (
                <>
                  <CountdownUnit value={days} label="d" />
                  <CountdownUnit value={hours} label="h" />
                  <CountdownUnit value={minutes} label="m" />
                  <CountdownUnit value={seconds} label="s" />
                </>
              )}
            </div>
          </div>
        </div>
        {!expired ? (
          <Link href={href} className="black-november-button mt-3 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition hover:-translate-y-0.5">
            {cta} <span aria-hidden="true">→</span>
          </Link>
        ) : null}
        <p className="black-november-disclaimer">
          Eligible USD checkouts only. Final job-specific fee is confirmed before payment.
        </p>
      </div>
    </aside>
  );
}

function CountdownUnit({ value, label }: { value: number; label: string }) {
  return (
    <span className="black-november-countdown-unit">
      <strong>{String(value).padStart(2, "0")}</strong>
      <span>{label}</span>
    </span>
  );
}
