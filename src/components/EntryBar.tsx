"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, LoaderCircle, SendHorizontal, Sparkles } from "lucide-react";
import ConfirmCard, { type CategoryOption, type SheetRequest, type SheetResult } from "@/components/ConfirmCard";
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
  today,
}: {
  userId: string;
  categories: CategoryOption[];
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
      <div className="fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-[456px]">
        <p
          aria-live="polite"
          className={`mx-2 mb-2 w-fit rounded-full bg-ink px-4 py-2 text-body font-medium text-on-ink shadow-lg transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${status ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"}`}
        >
          {status?.text}
        </p>
        <form
          onSubmit={submitText}
          aria-busy={busy}
          className="glass-strong glass-refract flex items-center gap-1.5 rounded-full py-1.5 pl-4 pr-1.5"
        >
          <Sparkles aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-tim-text" />
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={busy}
            aria-label="Ghi một khoản"
            placeholder='gõ: "trà sữa 35k"...'
            enterKeyHint="send"
            autoComplete="off"
            maxLength={500}
            className="min-h-11 min-w-0 flex-1 rounded-full bg-transparent px-0.5 text-body text-ink placeholder:text-muted disabled:opacity-60"
          />
          {busy ? (
            <span className="flex size-11 shrink-0 items-center justify-center text-tim-text" role="status" aria-label="Đang đọc">
              <LoaderCircle aria-hidden size={22} className="animate-spin motion-reduce:animate-none" />
            </span>
          ) : hasText ? (
            <button
              type="submit"
              aria-label="Gửi"
              className="press accent-fill accent-glow flex size-11 shrink-0 items-center justify-center rounded-full text-on-tim hover:brightness-110"
            >
              <SendHorizontal aria-hidden size={20} />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Chụp hoá đơn"
              onClick={() => fileRef.current?.click()}
              className="press accent-fill accent-glow flex size-11 shrink-0 items-center justify-center rounded-full text-on-tim hover:brightness-110"
            >
              <Camera aria-hidden size={20} strokeWidth={1.75} />
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => open({ mode: "create", entry: null, typed: text.trim() || undefined, source: "manual" })}
            className="press min-h-11 shrink-0 rounded-full px-3 text-body font-semibold text-tim-text hover:bg-tim-soft disabled:opacity-60"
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
          today={today}
          onClose={(result) => closed(sheet.request, result)}
        />
      )}
    </>
  );
}
