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
      className="glass-strong glass-refract fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[456px] rounded-full p-1.5"
    >
      <ul className="flex">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 py-1 text-[0.75rem] leading-4 ${
                  active ? "bg-tim-soft font-semibold text-tim-text" : "font-medium text-muted hover:text-ink"
                }`}
              >
                <Icon aria-hidden size={20} strokeWidth={active ? 2.25 : 1.75} />
                <span className="truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
