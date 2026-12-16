"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ChartPie, House, NotebookPen, Settings } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Trang chính", icon: House },
  { href: "/lich", label: "Lịch", icon: CalendarDays },
  { href: "/thong-ke", label: "Thống kê", icon: ChartPie },
  { href: "/so-no", label: "Sổ nợ", icon: NotebookPen },
  { href: "/cai-dat", label: "Cài đặt", icon: Settings },
];

export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="flex">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 px-0.5 pb-1.5 pt-2 text-[0.75rem] leading-4 ${
                  active ? "font-semibold text-tim-text" : "font-medium text-muted hover:text-ink"
                }`}
              >
                <span
                  aria-hidden
                  className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? "bg-tim-soft" : ""}`}
                >
                  <Icon size={20} strokeWidth={active ? 2.25 : 1.75} />
                </span>
                <span className="truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
