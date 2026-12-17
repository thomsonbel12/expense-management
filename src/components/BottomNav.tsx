"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { CalendarDays, ChartPie, House, NotebookPen, Settings } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Trang chính", icon: House },
  { href: "/lich", label: "Lịch", icon: CalendarDays },
  { href: "/thong-ke", label: "Thống kê", icon: ChartPie },
  { href: "/so-no", label: "Sổ nợ", icon: NotebookPen },
  { href: "/cai-dat", label: "Cài đặt", icon: Settings },
];

const isActive = (href: string, pathname: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

type VTDocument = Document & { startViewTransition?: (cb: () => Promise<void>) => unknown };

/**
 * The floating nav pill. The active tab sits on an accent-gradient pill that slides between tabs;
 * where the browser has View Transitions, a tab switch cross-fades the screen (reduced motion: plain switch).
 */
export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const done = useRef<(() => void) | null>(null);
  const index = ITEMS.findIndex((i) => isActive(i.href, pathname));

  // the new screen has committed: let the view transition capture it
  useEffect(() => {
    done.current?.();
    done.current = null;
  }, [pathname]);

  function go(e: React.MouseEvent<HTMLAnchorElement>, href: string) {
    const doc = document as VTDocument;
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (pathname === href || !doc.startViewTransition) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    doc.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          done.current?.();
          done.current = resolve;
          // never hold the screen frozen for long if the route is slow to commit
          setTimeout(resolve, 1200);
          router.push(href);
        }),
    );
  }

  return (
    <nav
      aria-label="Điều hướng chính"
      className="glass-strong glass-refract fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[456px] rounded-full p-1.5"
    >
      <div className="relative">
      {index >= 0 && (
        <span
          aria-hidden
          className="accent-fill accent-glow pointer-events-none absolute inset-y-0 left-0 w-1/5 rounded-full transition-transform duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
          style={{ transform: `translateX(${index * 100}%)` }}
        />
      )}
      <ul className="relative flex">
        {ITEMS.map(({ href, label, icon: Icon }, i) => {
          const active = i === index;
          return (
            <li key={href} className="relative min-w-0 flex-1">
              <Link
                href={href}
                onClick={(e) => go(e, href)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 py-1 text-[0.6875rem] leading-4 tracking-[-0.01em] transition-[color,transform] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.92] motion-reduce:active:scale-100 ${
                  active ? "font-semibold text-on-tim [text-shadow:none]" : "font-medium text-muted hover:text-ink"
                }`}
              >
                <Icon aria-hidden size={21} strokeWidth={active ? 2.25 : 1.75} className={`transition-transform duration-300 ${active ? "scale-110" : ""}`} />
                <span className="max-w-full truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      </div>
    </nav>
  );
}
