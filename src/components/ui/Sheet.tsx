"use client";

import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { useSheetDrag } from "./useSheetDrag";

/** Bottom sheet on a native <dialog>: Esc and a tap on the backdrop close it. */
export default function Sheet({
  title,
  onClose,
  canDismiss,
  children,
}: {
  title: string;
  onClose: () => void;
  /** false while a save is in flight: a swipe then springs back instead of closing */
  canDismiss?: () => boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useSheetDrag(ref, onClose, canDismiss);
  useKeyboardLift(ref);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  // closed in a layout cleanup, i.e. before the node leaves the page, so focus returns to the trigger
  useLayoutEffect(() => {
    const el = ref.current;
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-t`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="sheet fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-sheet border-t border-rule bg-raised p-0 text-ink"
    >
      <div className="sheet-body px-6 pt-3">
        <div data-sheet-grip className="sheet-grip">
          <div aria-hidden className="mx-auto mb-5 h-0.5 w-8 bg-rule-strong" />
          <h2 id={`${id}-t`} className="text-[1.625rem] leading-8 tracking-[-0.02em]">
            {title}
          </h2>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/**
 * iOS lays the keyboard over the page without shrinking it, so a bottom sheet ends up under the keys.
 * Follow the visual viewport instead: sit the sheet on top of the keyboard, cap its height to what is
 * left, and keep the focused field in view.
 */
function useKeyboardLift(ref: React.RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const el = ref.current;
    const vv = window.visualViewport;
    if (!el || !vv) return;
    const fit = () => {
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      el.style.bottom = covered ? `${covered}px` : "";
      el.style.maxHeight = covered ? `${Math.round(vv.height * 0.92)}px` : "";
    };
    const reveal = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (t.matches("input, textarea, select")) setTimeout(() => t.scrollIntoView({ block: "nearest" }), 300);
    };
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    el.addEventListener("focusin", reveal);
    fit();
    return () => {
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
      el.removeEventListener("focusin", reveal);
    };
  }, [ref]);
}
