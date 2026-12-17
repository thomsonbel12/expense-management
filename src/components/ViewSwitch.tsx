import Link from "next/link";

const base = "flex min-h-11 flex-1 items-center justify-center rounded-[0.625rem] text-body font-medium focus-visible:outline-2";

/** "Tháng | Năm" switch of Thống kê. Plain links, so the view is in the URL; `month` and `year` keep the other view's place. */
export default function ViewSwitch({ view, month, year }: { view: "thang" | "nam"; month: string; year: number }) {
  return (
    <nav aria-label="Kiểu xem" className="glass-list flex gap-1 rounded-control p-1">
      <Link
        href={`/thong-ke?m=${month}`}
        aria-current={view === "thang" ? "page" : undefined}
        className={`${base} ${view === "thang" ? "bg-tim-soft text-tim-text" : "text-muted"}`}
      >
        Tháng
      </Link>
      <Link
        href={`/thong-ke?v=nam&y=${year}`}
        aria-current={view === "nam" ? "page" : undefined}
        className={`${base} ${view === "nam" ? "bg-tim-soft text-tim-text" : "text-muted"}`}
      >
        Năm
      </Link>
    </nav>
  );
}
