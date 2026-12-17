import Link from "next/link";
import Money, { type MoneyKind } from "./Money";

/**
 * The top of every screen: a serif title on the navy band (.band), which ends where the page begins. An optional back link
 * (mono, above the title), a display amount with its mono caption, and extra content (a month strip,
 * a switch) sit between the title and the rule.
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
  /** short caption under the amount, e.g. "Còn nợ tính đến hôm nay" */
  amountLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="band px-6 pb-5 pt-[calc(2rem+env(safe-area-inset-top))]">
      {back && (
        <Link
          href={back.href}
          className="label -ml-2 -mt-3 mb-1 inline-flex min-h-11 items-center gap-1.5 px-2 text-ink hover:text-accent-text"
        >
          <span aria-hidden>←</span>
          {back.label}
        </Link>
      )}
      <h1 className="text-screen font-normal">{title}</h1>
      {amount !== undefined && (
        <div className="mt-3">
          {amountLabel && <p className="label">{amountLabel}</p>}
          <Money amount={amount} kind={amountKind} size="hero" className="block" />
        </div>
      )}
      {children && <div className="mt-4">{children}</div>}
    </header>
  );
}
