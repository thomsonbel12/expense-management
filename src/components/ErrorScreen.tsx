"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";

/**
 * Shown by error.tsx / global-error.tsx when a page fails to load (often a flaky
 * network): a short Vietnamese note and Thử lại, which re-fetches the page.
 */
export default function ErrorScreen({ reset }: { reset: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <section className="px-4 pt-[calc(3rem+env(safe-area-inset-top))]">
      {/* one glass panel: global-error and not-found have no Scene, only the flat sky color behind */}
      <div className="glass-list rounded-panel px-5 py-6">
        {/* torn page: 1.5px ink strokes, one tim accent */}
        <svg
          aria-hidden
          viewBox="0 0 128 96"
          className="h-24 w-auto text-ink"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M30 10h56l12 12v64H30z" />
          <path d="M86 10v12h12" />
          <path d="M40 34h40M40 44h40M40 54h22" />
          <path className="text-tim-text" stroke="currentColor" d="M30 70l10-6 9 7 10-7 9 7 10-7 9 7 11-6" />
        </svg>
        <h1 className="mt-4 text-section font-semibold text-ink">Chưa mở được trang này</h1>
        <p className="mt-2 max-w-[34ch] text-body text-muted">
          Có thể mạng đang chập chờn. Dữ liệu đã lưu của bạn vẫn còn nguyên, bạn thử lại nhé.
        </p>
        <Button
          className="mt-6"
          disabled={pending}
          onClick={() =>
            startTransition(() => {
              router.refresh();
              reset();
            })
          }
        >
          {pending ? "Đang thử lại…" : "Thử lại"}
        </Button>
      </div>
    </section>
  );
}
