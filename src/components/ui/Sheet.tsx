"use client";

import { useEffect, useId, useRef } from "react";

/** Bottom sheet on a native <dialog>: Esc and a tap on the backdrop close it. */
export default function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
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
      className="sheet fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-card bg-card p-0 text-ink shadow-float"
    >
      <div className="px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">
        <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <h2 id={`${id}-t`} className="text-section font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
