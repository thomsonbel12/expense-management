import Link from "next/link";

/** 404: a plain ledger page, same paper and rules as the app, with one way back. */
export default function NotFound() {
  return (
    <main className="mx-auto min-h-dvh max-w-[480px] px-6 pt-[calc(3rem+env(safe-area-inset-top))]">
      <p className="label">Lỗi 404</p>
      <h1 className="mt-3 border-b border-rule pb-4 text-screen text-balance">Không tìm thấy trang này</h1>
      <p className="mt-4 max-w-[34ch] text-body italic text-muted">
        Đường dẫn có thể đã cũ hoặc gõ chưa đúng. Dữ liệu của bạn vẫn còn nguyên.
      </p>
      <Link
        href="/"
        className="press mt-8 inline-flex min-h-12 items-center justify-center rounded-tag bg-accent px-5 font-mono text-[0.875rem] font-medium text-on-accent"
      >
        Về trang chính
      </Link>
    </main>
  );
}
