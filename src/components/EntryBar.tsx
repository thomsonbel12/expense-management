"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, LoaderCircle, SendHorizontal, Sparkles } from "lucide-react";
import ConfirmCard, { type CardOption, type CategoryOption, type SheetRequest, type SheetResult } from "@/components/ConfirmCard";
import { announceSaved } from "@/components/TxnList";
import { interpretReceipt, interpretText } from "@/app/(app)/entry-actions";
import { compressImage } from "@/lib/image/compress";
import { NETWORK_ERROR } from "@/lib/network";

// the Supabase browser client is only needed for receipt photos: load it on demand
const browserSupabase = () => import("@/lib/supabase/client").then((m) => m.createBrowserSupabase());

const FALLBACK = {
  QUOTA: "Hết lượt AI hôm nay, bạn nhập tay nhé",
  AI_ERROR: "AI đang lỗi, bạn nhập tay nhé",
} as const;

/**
 * The floating pill above the bottom nav. Text or a receipt photo goes to the AI, the
 * reading opens the confirm card; nothing is saved until the user taps Lưu.
 */
export default function EntryBar({
  userId,
  categories,
  cards = [],
  debtPeople,
  today,
}: {
  userId: string;
  categories: CategoryOption[];
  cards?: CardOption[];
  debtPeople?: { lent: string[]; borrowed: string[] };
  today: string;
}) {
  const [text, setText] = useState("");
  const [sheet, setSheet] = useState<{ key: number; request: SheetRequest } | null>(null);
  const [status, setStatus] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [busy, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => setStatus(null), status.tone === "error" ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [status]);

  const open = (request: SheetRequest) => setSheet((s) => ({ key: (s?.key ?? 0) + 1, request }));
  const removeReceipt = (path: string) =>
    void browserSupabase()
      .then((sb) => sb.storage.from("receipts").remove([path]))
      .catch(() => {});

  function submitText(e: React.FormEvent) {
    e.preventDefault();
    const typed = text.trim();
    if (!typed || busy) return;
    setStatus(null);
    startTransition(async () => {
      let res;
      try {
        res = await interpretText(typed);
      } catch {
        // the typed text stays in the box for another try
        setStatus({ text: NETWORK_ERROR, tone: "error" });
        return;
      }
      if (res.ok) open({ mode: "create", entry: res.entry, typed, source: "text" });
      else open({ mode: "create", entry: null, notice: FALLBACK[res.error], typed, source: "manual" });
    });
  }

  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setStatus(null);
    startTransition(async () => {
      let path: string;
      try {
        const blob = await compressImage(file);
        path = `${userId}/${crypto.randomUUID()}.jpg`;
        const { error } = await (await browserSupabase())
          .storage.from("receipts")
          .upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw error;
      } catch (err) {
        console.error("receipt upload", err);
        setStatus({ text: "Không tải được ảnh lên, bạn thử lại nhé", tone: "error" });
        return;
      }
      let res;
      try {
        res = await interpretReceipt(path);
      } catch {
        removeReceipt(path);
        setStatus({ text: NETWORK_ERROR, tone: "error" });
        return;
      }
      if (res.ok) {
        open({ mode: "create", entry: res.entry, receiptPath: path, source: "receipt" });
      } else {
        const notice = res.error === "QUOTA" ? FALLBACK.QUOTA : FALLBACK.AI_ERROR;
        open({ mode: "create", entry: null, notice, receiptPath: path, source: "receipt" });
      }
    });
  }

  function closed(request: SheetRequest, result: SheetResult) {
    setSheet(null);
    if (result.saved) {
      if (result.receiptDropped && request.mode === "create" && request.receiptPath) removeReceipt(request.receiptPath);
      setText("");
      announceSaved(result.savedIds);
      setStatus({ text: result.message, tone: "ok" });
    } else if (request.mode === "create" && request.receiptPath && !result.unsure) {
      // cancelled: the uploaded photo belongs to nothing, drop it
      removeReceipt(request.receiptPath);
    }
  }

  const hasText = text.trim().length > 0;

  return (
    <>
      <div data-entry-bar className="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-[480px]">
        <p
          aria-live="polite"
          className={`mx-6 mb-2 w-fit rounded-tag bg-ink px-3 py-2 font-mono text-[0.8125rem] leading-5 text-paper transition-opacity duration-200 ${status ? "opacity-100" : "pointer-events-none opacity-0"}`}
        >
          {status?.text}
        </p>
        <form
          onSubmit={submitText}
          aria-busy={busy}
          className="flex items-center gap-2 border-t border-rule bg-paper py-2 pl-6 pr-4"
        >
          {/* a bare line to write on: no box; focus draws a vermilion rule under it */}
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 transition-shadow focus-within:shadow-[inset_0_-1px_0_var(--accent)]">
            <Sparkles aria-hidden size={16} strokeWidth={1.25} className="shrink-0 text-muted" />
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={busy}
              aria-label="Ghi một khoản"
              placeholder="Gõ “trà sữa 35k”"
              enterKeyHint="send"
              autoComplete="off"
              maxLength={500}
              className="min-h-11 min-w-0 flex-1 bg-transparent text-[1.0625rem] text-ink focus-visible:outline-none disabled:opacity-60"
            />
          </label>
          {busy ? (
            <span className="flex size-11 shrink-0 items-center justify-center text-accent-text" role="status" aria-label="Đang đọc">
              <LoaderCircle aria-hidden size={20} strokeWidth={1.25} className="animate-spin motion-reduce:animate-none" />
            </span>
          ) : hasText ? (
            <button
              type="submit"
              aria-label="Gửi"
              className="press flex size-11 shrink-0 items-center justify-center rounded-tag bg-accent text-on-accent hover:bg-accent/90"
            >
              <SendHorizontal aria-hidden size={18} strokeWidth={1.5} />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Chụp hoá đơn"
              onClick={() => fileRef.current?.click()}
              className="press flex size-11 shrink-0 items-center justify-center rounded-tag border border-rule-strong text-ink hover:border-ink"
            >
              <Camera aria-hidden size={18} strokeWidth={1.25} />
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => open({ mode: "create", entry: null, typed: text.trim() || undefined, source: "manual" })}
            className="press min-h-11 shrink-0 px-2 font-mono text-[0.8125rem] font-medium text-ink underline decoration-rule-strong decoration-1 underline-offset-[5px] hover:decoration-ink disabled:opacity-60"
          >
            Nhập tay
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={pickPhoto}
            className="hidden"
            tabIndex={-1}
            aria-hidden
          />
        </form>
      </div>
      {sheet && (
        <ConfirmCard
          key={sheet.key}
          request={sheet.request}
          categories={categories}
          cards={cards}
          debtPeople={debtPeople}
          today={today}
          onClose={(result) => closed(sheet.request, result)}
        />
      )}
    </>
  );
}
