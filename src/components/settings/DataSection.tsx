"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileJson, FileSpreadsheet, Upload } from "lucide-react";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import { restoreFromFile } from "@/app/(app)/cai-dat/actions";
import { MAX_RESTORE_BYTES, RESTORE_TOO_BIG } from "@/lib/restore-limit";
import { useSettingsAction } from "./shared";

const rowCls = "flex min-h-16 w-full items-center gap-3.5 py-2 text-left hover:bg-accent-wash/50 focus-visible:-outline-offset-2";

function RowIcon({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden className="flex size-5 shrink-0 items-center justify-center text-muted">
      {children}
    </span>
  );
}

function RowText({ title, caption }: { title: string; caption: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-row text-ink">{title}</span>
      <span className="block text-caption italic text-muted">{caption}</span>
    </span>
  );
}

/** Xuất JSON / CSV and Khôi phục từ file JSON (owner only; the page hides this for demo). */
export default function DataSection() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const csvHref = `/api/export?format=csv${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`;
  const [notice, setNotice] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const restore = useSettingsAction(() => {
    setFile(null);
    setNotice("Đã khôi phục dữ liệu từ file");
    router.refresh();
  });

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    e.target.value = ""; // choosing the same file again still fires change
    setNotice(null);
    setPickError(null);
    restore.setError(null);
    if (!f) return;
    if (f.size > MAX_RESTORE_BYTES) return setPickError(RESTORE_TOO_BIG);
    setFile(f);
  }

  function confirm() {
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    restore.run(() => restoreFromFile(form));
  }

  return (
    <div>
      <ul className="mx-6 border-t border-rule">
        <li className="border-b border-rule">
          <a href="/api/export?format=json" download className={rowCls}>
            <RowIcon>
              <FileJson size={18} strokeWidth={1.25} />
            </RowIcon>
            <RowText title="Xuất JSON" caption="Đầy đủ mọi thứ, dùng để khôi phục." />
          </a>
        </li>
        <li className="border-b border-rule">
          <a href={csvHref} download className={rowCls}>
            <RowIcon>
              <FileSpreadsheet size={18} strokeWidth={1.25} />
            </RowIcon>
            <RowText
              title="Xuất CSV (Excel)"
              caption={from || to ? `Giao dịch ${from ? `từ ${from.split("-").reverse().join("/")}` : ""} ${to ? `đến ${to.split("-").reverse().join("/")}` : "đến nay"}`.trim() : "Mọi giao dịch, mở bằng Excel hoặc Google Sheets."}
            />
          </a>
          <div className="grid grid-cols-2 gap-3 pb-3 pl-[2.125rem]">
            <label className="text-caption italic text-muted">
              Xuất từ ngày
              <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="mt-1 block min-h-10 w-full rounded-tag border border-rule-strong bg-paper px-2 text-body not-italic text-ink" />
            </label>
            <label className="text-caption italic text-muted">
              Xuất đến ngày
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="mt-1 block min-h-10 w-full rounded-tag border border-rule-strong bg-paper px-2 text-body not-italic text-ink" />
            </label>
          </div>
        </li>
        <li>
          <button type="button" onClick={() => input.current?.click()} className={rowCls}>
            <RowIcon>
              <Upload size={18} strokeWidth={1.25} />
            </RowIcon>
            <RowText title="Khôi phục từ file JSON" caption="Chọn file JSON đã xuất trước đây." />
          </button>
          <input ref={input} type="file" accept="application/json,.json" onChange={pick} className="sr-only" tabIndex={-1} aria-hidden />
        </li>
      </ul>
      <p role="status" className={`mx-6 mt-3 min-h-[1.375rem] text-body ${pickError || restore.error ? "text-accent-text" : "text-ink"}`}>
        {file ? null : (pickError ?? restore.error ?? notice)}
      </p>

      {file && (
        <Sheet title="Toàn bộ dữ liệu hiện tại sẽ bị thay thế" onClose={() => !restore.pending && setFile(null)} canDismiss={() => !restore.pending}>
          <p className="mt-2 text-body">
            Mọi giao dịch, khoản nợ, danh mục và khoản cố định đang có sẽ được thay bằng nội dung của file{" "}
            <span className="font-mono text-[0.875rem] break-all">{file.name}</span>. Không hoàn tác được.
          </p>
          <p role="alert" className={`mt-3 min-h-[1.375rem] text-body text-accent-text ${restore.error ? "border-l-2 border-accent pl-3" : ""}`}>
            {restore.error}
          </p>
          <div className="mt-2 flex gap-3">
            <Button variant="secondary" onClick={() => setFile(null)} disabled={restore.pending}>
              Huỷ
            </Button>
            <Button variant="danger" onClick={confirm} disabled={restore.pending} className="flex-1">
              {restore.pending ? "Đang khôi phục…" : "Thay dữ liệu"}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
