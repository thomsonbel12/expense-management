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

// Tint per category (DESIGN.md "Richness" 1): a rounded tile with a soft gradient of the tint behind a
// full-colour icon (.tile in globals.css reads --tint). The tints are graphics only, never text.
const TINTS: Record<string, string> = {
  an_uong: "var(--t-tim)",
  luong: "var(--t-tim)",
  di_lai: "var(--t-500k)",
  lai_tiet_kiem: "var(--t-500k)",
  mua_sam: "var(--t-50k)",
  thuong: "var(--t-50k)",
  nha_o: "var(--t-10k)",
  dien_nuoc: "var(--t-10k)",
  gia_dinh: "var(--t-100k)",
  lai_cho_muon: "var(--t-100k)",
  suc_khoe: "var(--t-20k)",
  hoc_tap: "var(--t-20k)",
  lai_di_vay: "var(--t-20k)",
  giai_tri: "var(--t-ink)",
  khac_chi: "var(--t-ink)",
  khac_thu: "var(--t-ink)",
};

/** Category glyph on a tinted tile; custom categories (no system key) get their first letter in ink. */
export default function CategoryIcon({
  systemKey,
  name,
  size = "md",
}: {
  systemKey: string | null;
  name: string;
  /** md: 40px list rows; lg: 44px feature tiles */
  size?: "md" | "lg";
}) {
  const Icon = systemKey ? ICONS[systemKey] : undefined;
  const box = size === "lg" ? "size-11 rounded-[0.875rem]" : "size-10 rounded-tile";
  const style = { "--tint": categoryTintVar(systemKey) } as React.CSSProperties;
  if (Icon) {
    return (
      <span aria-hidden style={style} className={`tile flex shrink-0 items-center justify-center ${box}`}>
        <Icon size={size === "lg" ? 22 : 20} strokeWidth={1.75} />
      </span>
    );
  }
  const letter = name.trim().charAt(0).toLocaleUpperCase("vi") || "?";
  return (
    <span aria-hidden style={style} className={`tile flex shrink-0 items-center justify-center text-body font-semibold ${box}`}>
      <span className="text-ink">{letter}</span>
    </span>
  );
}

/** CSS color of a category's banknote tint, for tiles and chart bars. Custom categories use the ink-grey tint. */
export function categoryTintVar(systemKey: string | null): string {
  return (systemKey && TINTS[systemKey]) || "var(--t-ink)";
}
