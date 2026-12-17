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

/**
 * Category mark in the ledger's left gutter: a bare 18px glyph in muted ink, 1.25px strokes, no tile.
 * Custom categories (no system key) get their first letter in serif italic.
 */
export default function CategoryIcon({ systemKey, name }: { systemKey: string | null; name: string }) {
  const Icon = systemKey ? ICONS[systemKey] : undefined;
  if (Icon) {
    return (
      <span aria-hidden className="flex size-5 shrink-0 items-center justify-center text-muted">
        <Icon size={18} strokeWidth={1.25} />
      </span>
    );
  }
  const letter = name.trim().charAt(0).toLocaleUpperCase("vi") || "?";
  return (
    <span aria-hidden className="flex size-5 shrink-0 items-center justify-center text-row italic leading-none text-muted">
      {letter}
    </span>
  );
}
