"use client";

import { useEffect, useRef, type RefObject } from "react";

/** A body gesture must move down by more than this before it becomes a drag. */
export const BODY_DRAG_START_PX = 8;
/** A drag on the handle or title starts almost at once. */
export const GRIP_DRAG_START_PX = 3;
/** Dragged past this share of the sheet height, release closes it. */
export const DISMISS_FRACTION = 0.25;
/** A downward flick faster than this (px per ms) closes it. */
export const DISMISS_VELOCITY = 0.5;
/** How far a sheet that cannot close (saving in progress) follows the finger. */
export const BLOCKED_RESISTANCE = 0.25;
const EXIT_MS = 180;
const SPRING_MS = 220;

const INTERACTIVE = "input,select,textarea,button,a,label,[contenteditable='true']";

/** Body drag starts only at the top of the scroll, going mostly down, away from controls and selected text. */
export function canStartBodyDrag(o: {
  scrollTop: number;
  dx: number;
  dy: number;
  onInteractive: boolean;
  hasSelection: boolean;
}): boolean {
  if (o.scrollTop > 0 || o.onInteractive || o.hasSelection) return false;
  return o.dy > BODY_DRAG_START_PX && o.dy > Math.abs(o.dx);
}

/** Where the sheet sits for a finger travel of dy: never above 0, and stiff when it cannot close. */
export function dragOffset(dy: number, canDismiss: boolean): number {
  if (dy <= 0) return 0;
  return canDismiss ? dy : dy * BLOCKED_RESISTANCE;
}

export function releaseDecision(o: { dy: number; height: number; velocity: number; canDismiss: boolean }): "dismiss" | "restore" {
  if (!o.canDismiss) return "restore";
  if (o.dy > o.height * DISMISS_FRACTION || o.velocity > DISMISS_VELOCITY) return "dismiss";
  return "restore";
}

// Background scroll lock, shared by every open sheet (a count, so strict mode and stacked sheets are safe).
let locks = 0;
let lockedScrollY = 0;
let lockedPath = "";
function lockScroll() {
  if (locks++ > 0) return;
  lockedScrollY = window.scrollY;
  lockedPath = window.location.pathname;
  document.body.style.top = `-${lockedScrollY}px`;
  document.documentElement.classList.add("sheet-open");
}
function unlockScroll() {
  if (--locks > 0) return;
  locks = 0;
  document.documentElement.classList.remove("sheet-open");
  document.body.style.top = "";
  // after a route change the old offset belongs to another page
  if (window.location.pathname === lockedPath) window.scrollTo(0, lockedScrollY);
}

type Gesture = {
  id: number;
  type: string;
  startX: number;
  startY: number;
  grip: boolean;
  dragging: boolean;
  dy: number;
  samples: { t: number; y: number }[];
};

/**
 * Swipe down to close a bottom sheet <dialog>, plus a lock on the page scroll behind it.
 * Drags start on the handle and title (marked data-sheet-grip), or on the body at scrollTop 0.
 * onDismiss runs after the exit transition; canDismiss false makes the sheet spring back instead.
 */
export function useSheetDrag(ref: RefObject<HTMLDialogElement | null>, onDismiss: () => void, canDismiss: () => boolean = () => true) {
  const dismissRef = useRef(onDismiss);
  const canRef = useRef(canDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
    canRef.current = canDismiss;
  });

  useEffect(() => {
    lockScroll();
    return unlockScroll;
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let g: Gesture | null = null;
    let leaving = false;
    let disposed = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    };
    const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    const apply = (y: number) => {
      el.style.transform = y ? `translateY(${y}px)` : "";
      el.style.setProperty("--sheet-drag", String(Math.min(1, y / Math.max(1, el.offsetHeight))));
    };
    const animateTo = (y: number, ms: number, done?: () => void) => {
      if (reduced()) {
        apply(y);
        done?.();
        return;
      }
      el.style.transition = `transform ${ms}ms ease-out`;
      apply(y);
      let finished = false;
      const end = (ev?: Event) => {
        // transitions of children bubble up here: only the sheet's own transform counts
        if (ev && (ev.target !== el || (ev as TransitionEvent).propertyName !== "transform")) return;
        if (finished) return;
        finished = true;
        el.style.transition = "";
        el.removeEventListener("transitionend", end);
        done?.();
      };
      el.addEventListener("transitionend", end);
      later(() => end(), ms + 40);
    };

    // while the sheet is sliding out, Esc and taps must not reach the parent's close a second time
    const blockCancel = (ev: Event) => {
      if (!leaving) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
    };
    const setLeaving = (on: boolean) => {
      leaving = on;
      el.style.pointerEvents = on ? "none" : "";
    };
    const leave = () => {
      setLeaving(true);
      animateTo(el.offsetHeight, EXIT_MS, () => {
        if (disposed) return;
        dismissRef.current();
        // the parent may refuse (a guarded onClose): if the sheet is still open two frames later, bring it back
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (disposed || !el.isConnected || !el.open) return;
            setLeaving(false);
            animateTo(0, SPRING_MS);
          }),
        );
      });
    };

    const onDown = (e: PointerEvent) => {
      if (leaving || (g && g.dragging) || (e.pointerType === "mouse" && e.button !== 0)) return;
      g = null; // a gesture that never became a drag is replaced
      const target = e.target as Element | null;
      const grip = Boolean(target?.closest("[data-sheet-grip]"));
      // a mouse drag in the body would fight text selection, so the mouse drags by the grip only
      if (!grip && e.pointerType === "mouse") return;
      if (!grip) {
        const onInteractive = Boolean(target?.closest(INTERACTIVE));
        const hasSelection = !(window.getSelection()?.isCollapsed ?? true);
        if (el.scrollTop > 0 || onInteractive || hasSelection) return;
      }
      g = { id: e.pointerId, type: e.pointerType, startX: e.clientX, startY: e.clientY, grip, dragging: false, dy: 0, samples: [] };
    };

    const onMove = (e: PointerEvent) => {
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (!g.dragging) {
        const start = g.grip
          ? dy > GRIP_DRAG_START_PX && dy > Math.abs(dx)
          : canStartBodyDrag({ scrollTop: el.scrollTop, dx, dy, onInteractive: false, hasSelection: false });
        if (!start) return;
        g.dragging = true;
        g.startY = e.clientY; // measured from where the drag began, so the sheet does not jump
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // not capturable (synthetic event): the drag still works inside the dialog
        }
        el.style.transition = "none";
      }
      g.dy = e.clientY - g.startY;
      g.samples.push({ t: e.timeStamp, y: e.clientY });
      g.samples = g.samples.filter((s) => e.timeStamp - s.t <= 100);
      apply(dragOffset(g.dy, canRef.current()));
      e.preventDefault();
    };

    const finish = (e: PointerEvent, cancelled: boolean) => {
      if (!g || e.pointerId !== g.id) return;
      const done = g;
      g = null;
      if (!done.dragging) return;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // already released
      }
      // the click that follows a drag must not count as a backdrop tap
      const swallow = (ev: Event) => ev.stopPropagation();
      el.addEventListener("click", swallow, { capture: true, once: true });
      later(() => el.removeEventListener("click", swallow, true), 0);
      const first = done.samples[0];
      const last = done.samples[done.samples.length - 1];
      const velocity = first && last && last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
      const decision = cancelled
        ? "restore"
        : releaseDecision({ dy: done.dy, height: el.offsetHeight, velocity, canDismiss: canRef.current() });
      if (decision === "dismiss") leave();
      else animateTo(0, SPRING_MS);
    };
    const onUp = (e: PointerEvent) => finish(e, false);
    const onCancel = (e: PointerEvent) => finish(e, true);
    // touch has implicit capture on its target, whose release bubbles here when we take capture: only our own capture ending counts
    const onLost = (e: PointerEvent) => {
      if (e.target === el) finish(e, true);
    };

    // Touch: once a body drag is on, stop the browser from taking the gesture over as a scroll.
    let prevY = 0;
    const onTouchStart = (e: TouchEvent) => {
      prevY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? 0;
      const pending = g && !g.grip && el.scrollTop <= 0 && y - prevY > 0;
      prevY = y;
      if (e.cancelable && (g?.dragging || pending)) e.preventDefault();
    };

    el.addEventListener("cancel", blockCancel, true);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    el.addEventListener("lostpointercapture", onLost);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      disposed = true;
      timers.forEach(clearTimeout);
      el.removeEventListener("cancel", blockCancel, true);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      el.removeEventListener("lostpointercapture", onLost);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, [ref]);
}
