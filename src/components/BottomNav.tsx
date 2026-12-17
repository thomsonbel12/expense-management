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
 * The floating nav pill. The active tab is the screen's accent: tim-text icon and label with a soft
 * tim-soft capsule behind the icon. Where the browser has View Transitions, a tab switch cross-fades
 * the screen (reduced motion: plain switch).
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
          setTimeout(resolve, 600);
          router.push(href);
        }),
    );
  }

  return (
    <nav
      aria-label="Điều hướng chính"
      className="glass-strong glass-refract fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[456px] rounded-full px-1.5 py-1"
    >
      <ul className="flex">
        {ITEMS.map(({ href, label, icon: Icon }, i) => {
          const active = i === index;
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                onClick={(e) => go(e, href)}
                aria-current={active ? "page" : undefined}
                className={`press flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] py-1 text-[0.6875rem] leading-4 ${
                  active ? "font-semibold text-tim-text" : "font-medium text-muted hover:text-ink"
                }`}
              >
                {/* the active tab: a soft tim-soft capsule behind the icon, the label stays on the glass */}
                <span
                  aria-hidden
                  className={`grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 ${active ? "bg-tim-soft" : ""}`}
                >
                  <Icon size={20} strokeWidth={active ? 2 : 1.75} />
                </span>
                <span className="max-w-full truncate px-0.5">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
