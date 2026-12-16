"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Trang chính", icon: "🏠" },
  { href: "/lich", label: "Lịch", icon: "📅" },
  { href: "/thong-ke", label: "Thống kê", icon: "📊" },
  { href: "/so-no", label: "Sổ nợ", icon: "📒" },
  { href: "/cai-dat", label: "Cài đặt", icon: "⚙️" },
];

export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-xl">
        {ITEMS.map((i) => {
          const active = i.href === "/" ? pathname === "/" : pathname.startsWith(i.href);
          return (
            <li key={i.href} className="flex-1">
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "font-semibold text-emerald-700" : "text-stone-500"}`}
              >
                <span aria-hidden className="text-lg leading-none">{i.icon}</span>
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
