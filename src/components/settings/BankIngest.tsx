"use client";

import { useState, useTransition } from "react";
import { Copy } from "lucide-react";
import Button from "@/components/ui/Button";
import { createIngestToken, removeIngestToken, saveIngestReviewAll, saveIngestSkipWords } from "@/app/(app)/cai-dat/actions";
import { ErrorLine, NETWORK_ERROR, inputCls, useSettingsAction } from "./shared";

/** One value with a copy button (the token is shown once, so copying matters). */
function CopyLine({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3">
      <p className="label">{label}</p>
      <div className="mt-1 flex items-center gap-2 border-b border-rule pb-1.5">
        <code className="num min-w-0 flex-1 break-all text-label text-ink">{value}</code>
        <button
          type="button"
          aria-label={`Chép ${label.toLowerCase()}`}
          onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true))}
          className="press flex min-h-11 shrink-0 items-center gap-1 px-2 font-mono text-[0.75rem] text-accent-text"
        >
          <Copy aria-hidden size={14} strokeWidth={1.5} />
          {copied ? "Đã chép" : "Chép"}
        </button>
      </div>
    </div>
  );
}

/**
 * Cài đặt → Tự ghi từ ngân hàng: makes the token an iPhone Shortcut sends with each bank SMS or
 * notification to /api/ingest/bank, and says how to set the Shortcut up.
 */
export default function BankIngest({ since, skipWords, reviewAll }: { since: string | null; skipWords: string[]; reviewAll: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const [pending, start] = useTransition();
  const url = typeof window === "undefined" ? "/api/ingest/bank" : `${window.location.origin}/api/ingest/bank`;

  const run = (fn: () => Promise<void>) =>
    start(async () => {
      setError(null);
      try {
        await fn();
      } catch {
        setError(NETWORK_ERROR);
      }
    });
  const make = () =>
    run(async () => {
      const r = await createIngestToken();
      if (!r.ok) return setError(r.error);
      setToken(r.token);
      setArmed(false);
    });
  const off = () =>
    run(async () => {
      if (!armed) return setArmed(true);
      const r = await removeIngestToken();
      if (!r.ok) return setError(r.error);
      setToken(null);
      setArmed(false);
    });

  return (
    <div className="mx-6">
      {token ? (
        <>
          <p className="text-body text-ink">Chép hai dòng dưới vào Phím tắt. Mã chỉ hiện lần này.</p>
          <CopyLine label="Địa chỉ" value={url} />
          <CopyLine label="Mã" value={`Bearer ${token}`} />
          <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-body text-ink marker:text-muted">
            <li>
              Mở app <b>Phím tắt</b> → <b>Tự động hoá</b> → <b>+</b> → <b>Thông báo</b> và chọn app ngân hàng (hoặc <b>Email</b>, <b>Tin nhắn</b> nếu ngân hàng báo bằng thư, SMS), chọn <b>Chạy ngay</b>.
            </li>
            <li>
              Thêm tác vụ <b>Lấy nội dung của URL</b>: dán Địa chỉ; Phương thức <b>POST</b>; Tiêu đề thêm <b>Authorization</b> = Mã; Yêu cầu nội dung <b>JSON</b> → <b>Thêm trường mới</b> → <b>Văn bản</b>, khoá <b>text</b>, giá trị là biến <b>Đầu vào phím tắt</b> (nội dung thông báo, thư hay tin).
            </li>
            <li>
              Thêm <b>Lấy giá trị từ điển</b> với khoá <b>message</b>, rồi <b>Hiện thông báo</b> để biết đã ghi gì.
            </li>
          </ol>
          <p className="mt-3 text-caption italic text-muted">
            Bấm ▶ để thử ngay thì app trả lời “Nội dung trống”, vì chưa có thông báo nào: thế là mã đã đúng. Tin khuyến mãi, OTP được bỏ qua; khoản bạn đã nhập tay trong vài giờ trước, cùng số tiền, cũng không bị ghi lần hai.
          </p>
        </>
      ) : since ? (
        <p className="text-body text-ink">
          Đang bật từ {new Date(since).toLocaleDateString("vi-VN")}. Mã cũ chỉ hiện một lần; tạo mã mới thì Phím tắt cũ ngừng chạy.
        </p>
      ) : (
        <p className="text-body text-muted">Chưa bật.</p>
      )}
      <ErrorLine error={error} />
      <div className="mt-4 flex gap-3">
        <Button onClick={make} disabled={pending} className="flex-1">
          {pending && !armed ? "Đang tạo…" : since || token ? "Tạo mã mới" : "Bật và tạo mã"}
        </Button>
        {(since || token) && (
          <Button variant="secondary" onClick={off} disabled={pending}>
            {armed ? "Bấm lần nữa để tắt" : "Tắt"}
          </Button>
        )}
      </div>
      {(since || token) && <ReviewAll initial={reviewAll} />}
      {(since || token) && <SkipWords initial={skipWords} />}
    </div>
  );
}

/** "Luôn chờ xác nhận": saved as soon as it is ticked. */
function ReviewAll({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const save = useSettingsAction();
  return (
    <div className="mt-6">
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={on}
          disabled={save.pending}
          onChange={(e) => {
            const next = e.target.checked;
            setOn(next);
            save.run(async () => {
              const res = await saveIngestReviewAll(next);
              if (!res.ok) setOn(!next);
              return res;
            });
          }}
          className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
        />
        <span>
          <span className="block text-row text-ink">Luôn chờ xác nhận</span>
          <span className="block text-caption italic text-muted">
            Mọi thông báo ngân hàng vào Chờ xác nhận (chuông trên Trang chính) để bạn chọn nhóm, không tự ghi nữa.
          </span>
        </span>
      </label>
      <ErrorLine error={save.error} />
    </div>
  );
}

/** "Chuyển nội bộ": a notice with one of these words may be money between your own accounts; it waits in Chờ xác nhận. */
function SkipWords({ initial }: { initial: string[] }) {
  const [value, setValue] = useState(initial.join(", "));
  const [saved, setSaved] = useState(false);
  const save = useSettingsAction(() => setSaved(true));
  return (
    <form
      noValidate
      className="mt-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.run(() => saveIngestSkipWords(value));
      }}
    >
      <label htmlFor="skip-words" className="label block">
        Chuyển nội bộ: chờ xác nhận khi nội dung có
      </label>
      <textarea
        id="skip-words"
        rows={2}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
          save.setError(null);
        }}
        className={`${inputCls} resize-none py-2`}
      />
      <p className="mt-1.5 text-caption italic text-muted">
        Cách nhau bằng dấu phẩy. Nạp MoMo, rút tiết kiệm, chuyển sang tài khoản khác của bạn (thêm tên bạn, ví dụ NGUYEN VAN A) chưa chắc là thu hay chi: khoản đó không tự ghi mà nằm ở Chờ xác nhận trên Trang chính để bạn chọn nhóm, ví tiết kiệm hoặc Bỏ qua. Không phân biệt hoa thường, có dấu hay không.
      </p>
      <ErrorLine error={save.error} />
      <Button type="submit" variant="secondary" disabled={save.pending} className="mt-3">
        {save.pending ? "Đang lưu…" : saved ? "Đã lưu" : "Lưu"}
      </Button>
    </form>
  );
}
