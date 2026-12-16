import Link from "next/link";

/** 404: no Scene here either, so the text sits on one glass panel over the flat sky color. */
export default function NotFound() {
  return (
    <main className="mx-auto min-h-dvh max-w-[480px] px-4 pt-[calc(3rem+env(safe-area-inset-top))]">
      <div className="glass-list rounded-panel px-5 py-6">
        <h1 className="text-section font-semibold text-ink">Không tìm thấy trang này</h1>
        <p className="mt-2 max-w-[34ch] text-body text-muted">Đường dẫn có thể đã cũ hoặc gõ chưa đúng. Dữ liệu của bạn vẫn còn nguyên.</p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-control bg-tim px-5 text-body font-semibold text-on-tim hover:bg-tim/90"
        >
          Về trang chính
        </Link>
      </div>
    </main>
  );
}
