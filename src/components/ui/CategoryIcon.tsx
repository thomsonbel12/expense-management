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

// system_key → the pigment its mark is drawn in (DESIGN.md "Category colours"); tokens cat-<name> and cat-<name>-wash
const PIGMENT: Record<string, string> = {
  an_uong: "red",
  di_lai: "blue",
  mua_sam: "plum",
  nha_o: "brown",
  dien_nuoc: "amber",
  gia_dinh: "rose",
  giai_tri: "indigo",
  suc_khoe: "teal",
  hoc_tap: "blue",
  lai_di_vay: "red",
  khac_chi: "brown",
  luong: "green",
  lai_tiet_kiem: "green",
  lai_cho_muon: "teal",
  thuong: "amber",
  khac_thu: "green",
};

export function categoryPigment(systemKey: string | null): string | null {
  return (systemKey && PIGMENT[systemKey]) || null;
}

/**
 * Category mark in the ledger's left gutter: an 18px glyph in its category's pigment on a small tile of the
 * same pigment's wash. Custom categories (no system key) get their first letter in serif italic, in muted
 * ink on a rule-coloured tile.
 */
export default function CategoryIcon({ systemKey, name }: { systemKey: string | null; name: string }) {
  const Icon = systemKey ? ICONS[systemKey] : undefined;
  const pigment = categoryPigment(systemKey);
  const tile = "flex size-8 shrink-0 items-center justify-center rounded-md";
  if (Icon) {
    return (
      <span
        aria-hidden
        className={tile}
        style={pigment ? { color: `var(--cat-${pigment})`, backgroundColor: `var(--cat-${pigment}-wash)` } : undefined}
      >
        <Icon size={18} strokeWidth={1.5} />
      </span>
    );
  }
  const letter = name.trim().charAt(0).toLocaleUpperCase("vi") || "?";
  return (
    <span aria-hidden className={`${tile} bg-rule/60 text-row italic leading-none text-muted`}>
      {letter}
    </span>
  );
}
