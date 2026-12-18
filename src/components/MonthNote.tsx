"use client";

import { useState, useTransition } from "react";
import Button from "@/components/ui/Button";
import { writeNote } from "@/app/(app)/thong-ke/actions";

const ERROR = {
  QUOTA: "Hết lượt AI hôm nay, mai thử lại nhé",
  AI_ERROR: "AI đang lỗi, bạn thử lại sau nhé",
  EMPTY: "Tháng này chưa có khoản nào để nhận xét",
} as const;

/** "Nhận xét tháng": the stored AI note, and a button that writes or rewrites it (one AI call). */
export default function MonthNote({ month, note }: { month: string; note: { body: string; createdAt: string } | null }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const write = () =>
    start(async () => {
      setError(null);
      try {
        const res = await writeNote(month);
        if (!res.ok) setError(ERROR[res.error]);
      } catch {
        setError(ERROR.AI_ERROR);
      }
    });
  const written = note ? new Date(note.createdAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }) : null;

  return (
    <section aria-labelledby="note" className="px-6 pt-8">
      <h2 id="note" className="text-section">
        Nhận xét tháng
      </h2>
      {note && (
        <>
          <p data-testid="month-note" className="mt-3 text-row text-ink">
            {note.body}
          </p>
          <p className="label mt-1">viết ngày {written}</p>
        </>
      )}
      <Button variant={note ? "ghost" : "secondary"} className={note ? "mt-2 px-0" : "mt-3"} disabled={pending} onClick={write}>
        {pending ? "Đang viết…" : note ? "Viết lại" : "Viết nhận xét"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-caption italic text-accent-text">
          {error}
        </p>
      )}
    </section>
  );
}
