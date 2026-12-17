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
 * The tab bar: flush to the bottom edge under one rule, serif labels, the current tab in ink with a
 * vermilion tick on the rule. Where the browser has View Transitions, a tab switch cross-fades the
 * screen (reduced motion: plain switch).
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
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px] border-t border-rule bg-paper px-1 pb-[env(safe-area-inset-bottom)]"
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
                className={`press relative flex min-h-14 flex-col items-center justify-center gap-1 text-[0.75rem] leading-4 tracking-[-0.015em] min-[380px]:text-[0.78125rem] focus-visible:-outline-offset-2 ${
                  active ? "font-medium text-ink" : "text-muted hover:text-ink"
                }`}
              >
                {/* the current tab: a short vermilion tick on the top rule */}
                {active && <span aria-hidden className="absolute -top-px left-1/2 h-0.5 w-6 -translate-x-1/2 bg-accent" />}
                <Icon aria-hidden size={20} strokeWidth={active ? 1.5 : 1.25} />
                <span className="max-w-full truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
