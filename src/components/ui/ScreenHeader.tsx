import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import Money, { type MoneyKind } from "./Money";

/**
 * The top block of every screen: text sits directly on the sky of the forest scene
 * (no panel), so the hero amount reads against the calm open sky.
 */
export default function ScreenHeader({
  title,
  amount,
  amountKind = "neutral",
  amountLabel,
  back,
  children,
}: {
  title: string;
  /** link shown above the title, e.g. back to the list */
  back?: { href: string; label: string };
  amount?: number;
  amountKind?: MoneyKind;
  /** short caption under the hero amount, e.g. "Đã chi trong tháng" */
  amountLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="px-6 pb-4 pt-[calc(1.5rem+env(safe-area-inset-top))]">
      {back && (
        <Link href={back.href} className="hero-chip -ml-2 -mt-2 mb-1 inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-body font-medium text-tim-text">
          <ChevronLeft aria-hidden size={18} />
          {back.label}
        </Link>
      )}
      <h1 className="text-screen font-semibold leading-10">{title}</h1>
      {amount !== undefined && (
        <div className="mt-2">
          <Money amount={amount} kind={amountKind} size="hero" className="block leading-12" />
          {amountLabel && <p className="hero-chip inline-block rounded-full px-3 text-caption text-muted">{amountLabel}</p>}
        </div>
      )}
      {/* panels under the title line up with the panels below (16px from the edge) */}
      {children && <div className="-mx-2 mt-4">{children}</div>}
    </header>
  );
}
