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

const COLOR: Record<MoneyKind, string> = {
  expense: "text-ink",
  income: "text-vao",
  debt: "text-no",
  neutral: "text-ink",
  loss: "text-ra-warn",
};

const SIZE: Record<MoneySize, string> = {
  hero: "text-hero font-semibold",
  stat: "text-screen font-semibold",
  row: "text-row font-medium",
  caption: "text-caption font-medium",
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
    <span className={`num tabular-nums whitespace-nowrap ${COLOR[kind]} ${SIZE[size]} ${className}`.trim()}>
      {sign}
      {value}
    </span>
  );
}
