import { formatVnd, formatVndShort } from "@/lib/money";

export type MoneyKind = "expense" | "income" | "debt" | "neutral" | "loss";
export type MoneySize = "hero" | "stat" | "row" | "caption";

const SIGN: Record<MoneyKind, string> = {
  expense: "−", // true minus, not a hyphen
  income: "+",
  debt: "",
  neutral: "",
  loss: "−",
};

// The sign says in or out; income is also set in the gain ink (green on the page, gold on the navy band),
// money going out (an expense, or a month that ends below zero) takes the accent.
const COLOR: Record<MoneyKind, string> = {
  expense: "text-accent-text",
  income: "text-gain",
  debt: "text-ink",
  neutral: "text-ink",
  loss: "text-accent-text",
};

// hero and stat are display figures (light serif); row and caption are mono figures that line up in columns
const SIZE: Record<MoneySize, string> = {
  hero: "figure text-hero",
  stat: "figure text-stat",
  row: "num text-figure",
  caption: "num text-label",
};

/** A VND amount. The sign comes from `kind`, so pass the absolute value. */
export default function Money({
  amount,
  kind,
  size = "row",
  short = false,
  className = "",
}: {
  amount: number;
  kind: MoneyKind;
  size?: MoneySize;
  /** compact form (`6,53tr`) for tight tiles */
  short?: boolean;
  className?: string;
}) {
  const value = (short ? formatVndShort : formatVnd)(Math.abs(amount));
  const sign = amount === 0 ? "" : SIGN[kind];
  return (
    <span className={`tabular-nums whitespace-nowrap ${COLOR[kind]} ${SIZE[size]} ${className}`.trim()}>
      {sign}
      {value.endsWith("đ") ? (
        <>
          {value.slice(0, -1)}
          <span className="cur">đ</span>
        </>
      ) : (
        value
      )}
    </span>
  );
}
