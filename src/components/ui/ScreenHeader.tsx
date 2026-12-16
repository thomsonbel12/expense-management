import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import Money, { type MoneyKind } from "./Money";

/**
 * The top block of every screen, on giấy ô ly. Text starts right of the
 * pink margin line, like writing in a school notebook.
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
    <header className="oly border-b border-line pb-6 pl-10 pr-5 pt-[calc(1.5rem+env(safe-area-inset-top))]">
      {back && (
        <Link href={back.href} className="-ml-2 -mt-2 mb-1 inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-body font-medium text-tim-text">
          <ChevronLeft aria-hidden size={18} />
          {back.label}
        </Link>
      )}
      <h1 className="text-screen font-bold leading-10">{title}</h1>
      {amount !== undefined && (
        <div className="mt-2">
          <Money amount={amount} kind={amountKind} size="hero" className="block leading-12" />
          {amountLabel && <p className="text-caption text-muted">{amountLabel}</p>}
        </div>
      )}
      {children && <div className="mt-4">{children}</div>}
    </header>
  );
}
