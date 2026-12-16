import {
  BookOpen,
  Fuel,
  Gamepad2,
  Gift,
  HandCoins,
  House,
  Lightbulb,
  Package,
  Percent,
  PiggyBank,
  Pill,
  Plus,
  ShoppingCart,
  Users,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";

// system_key of the default categories → lucide icon (DESIGN.md "Icons")
const ICONS: Record<string, LucideIcon> = {
  an_uong: Utensils,
  di_lai: Fuel,
  mua_sam: ShoppingCart,
  nha_o: House,
  dien_nuoc: Lightbulb,
  gia_dinh: Users,
  giai_tri: Gamepad2,
  suc_khoe: Pill,
  hoc_tap: BookOpen,
  lai_di_vay: Percent,
  khac_chi: Package,
  luong: Wallet,
  lai_tiet_kiem: PiggyBank,
  lai_cho_muon: HandCoins,
  thuong: Gift,
  khac_thu: Plus,
};

// Icon circle tint per category (DESIGN.md "Richness" 1): 12% tint behind a full-color icon.
// Full class strings so Tailwind can see them.
const TIM = "bg-t-tim/12 dark:bg-t-tim/25 text-t-tim";
const C500K = "bg-t-500k/12 dark:bg-t-500k/25 text-t-500k";
const C50K = "bg-t-50k/12 dark:bg-t-50k/25 text-t-50k";
const C10K = "bg-t-10k/12 dark:bg-t-10k/25 text-t-10k";
const C100K = "bg-t-100k/12 dark:bg-t-100k/25 text-t-100k";
const C20K = "bg-t-20k/12 dark:bg-t-20k/25 text-t-20k";
const INK = "bg-t-ink/12 dark:bg-t-ink/25 text-t-ink";

const TINTS: Record<string, string> = {
  an_uong: TIM,
  luong: TIM,
  di_lai: C500K,
  lai_tiet_kiem: C500K,
  mua_sam: C50K,
  thuong: C50K,
  nha_o: C10K,
  dien_nuoc: C10K,
  gia_dinh: C100K,
  lai_cho_muon: C100K,
  suc_khoe: C20K,
  hoc_tap: C20K,
  lai_di_vay: C20K,
  giai_tri: INK,
  khac_chi: INK,
  khac_thu: INK,
};

/** Category glyph; custom categories (no system key) get their first letter. */
export default function CategoryIcon({
  systemKey,
  name,
}: {
  systemKey: string | null;
  name: string;
}) {
  const Icon = systemKey ? ICONS[systemKey] : undefined;
  if (Icon) {
    return (
      <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-full ${TINTS[systemKey!] ?? INK}`}>
        <Icon size={20} strokeWidth={1.75} />
      </span>
    );
  }
  const letter = name.trim().charAt(0).toLocaleUpperCase("vi") || "?";
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-t-ink/12 dark:bg-t-ink/25 text-body font-semibold text-ink">
      {letter}
    </span>
  );
}

const TINT_VARS: Record<string, string> = {
  [TIM]: "var(--t-tim)",
  [C500K]: "var(--t-500k)",
  [C50K]: "var(--t-50k)",
  [C10K]: "var(--t-10k)",
  [C100K]: "var(--t-100k)",
  [C20K]: "var(--t-20k)",
};

/** CSS color of a category's banknote tint, for chart bars. Custom categories use the ink-grey tint. */
export function categoryTintVar(systemKey: string | null): string {
  return (systemKey && TINT_VARS[TINTS[systemKey]]) || "var(--t-ink)";
}
