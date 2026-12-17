import Link from "next/link";

const base = "flex min-h-11 items-center border-b-2 -mb-px font-mono text-[0.8125rem] focus-visible:-outline-offset-2";

/**
 * "Tháng | Năm" of Thống kê: two underlined tabs on a rule. Plain links, so the view is in the URL;
 * `month` and `year` keep the other view's place.
 */
export default function ViewSwitch({ view, month, year }: { view: "thang" | "nam"; month: string; year: number }) {
  const tab = (on: boolean) => `${base} ${on ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`;
  return (
    <nav aria-label="Kiểu xem" className="flex gap-6 border-b border-rule">
      <Link href={`/thong-ke?m=${month}`} aria-current={view === "thang" ? "page" : undefined} className={tab(view === "thang")}>
        Tháng
      </Link>
      <Link href={`/thong-ke?v=nam&y=${year}`} aria-current={view === "nam" ? "page" : undefined} className={tab(view === "nam")}>
        Năm
      </Link>
    </nav>
  );
}
