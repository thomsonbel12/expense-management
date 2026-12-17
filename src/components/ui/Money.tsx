import { formatVnd } from "@/lib/money";

export type MoneyKind = "expense" | "income" | "debt" | "neutral";
export type MoneySize = "hero" | "stat" | "row" | "caption";

const SIGN: Record<MoneyKind, string> = {
  expense: "−", // true minus, not a hyphen
  income: "+",
  debt: "",
  neutral: "",
};

const COLOR: Record<MoneyKind, string> = {
  expense: "text-ink",
  income: "text-vao",
  debt: "text-no",
  neutral: "text-ink",
};

const SIZE: Record<MoneySize, string> = {
  hero: "text-hero font-bold",
  stat: "text-[1.75rem] leading-9 font-bold tracking-[-0.035em]",
  row: "text-row font-semibold",
  caption: "text-caption font-medium",
};

/** A VND amount. The sign comes from `kind`, so pass the absolute value. */
export default function Money({
  amount,
  kind,
  size = "row",
  className = "",
}: {
  amount: number;
  kind: MoneyKind;
  size?: MoneySize;
  className?: string;
}) {
  const value = formatVnd(Math.abs(amount));
  const sign = amount === 0 ? "" : SIGN[kind];
  return (
    <span className={`num tabular-nums whitespace-nowrap ${COLOR[kind]} ${SIZE[size]} ${className}`.trim()}>
      {sign}
      {value}
    </span>
  );
}
