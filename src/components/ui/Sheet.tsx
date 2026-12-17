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
      className="sheet glass-strong fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-panel p-0 text-ink"
    >
      <div className="sheet-body px-5 pt-3">
        <div data-sheet-grip className="sheet-grip">
          <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-muted/40" />
          <h2 id={`${id}-t`} className="text-section font-semibold">
            {title}
          </h2>
        </div>
        {children}
      </div>
    </dialog>
  );
}
