import {
  Baby, Beer, Bike, BookOpen, Briefcase, Bus, Camera, Car, Cigarette, Coffee, CupSoda, Droplet, Dumbbell, Film,
  Flower2, Fuel, Gamepad2, Gem, Gift, Glasses, GraduationCap, HandCoins, Heart, House, IceCreamCone, Landmark,
  Laptop, Lightbulb, Music, Package, Palette, ParkingMeter, PawPrint, Percent, PiggyBank, Pill, Pizza, Plane, Plus,
  Receipt, Sandwich, Scissors, Shield, Shirt, ShoppingBag, ShoppingCart, Smartphone, Sparkles, Stethoscope, Ticket,
  TrainFront, TreePine, Tv, Umbrella, Users, Utensils, Wallet, Wifi, Wine, Wrench,
  type LucideIcon,
} from "lucide-react";
import { categoryLook, type Glyph } from "@/lib/category-look";

export const GLYPH_ICONS: Record<Glyph, LucideIcon> = {
  Utensils, Coffee, CupSoda, Pizza, Sandwich, IceCreamCone, Beer, Wine,
  Fuel, Car, Bike, Bus, TrainFront, Plane, ParkingMeter,
  ShoppingCart, ShoppingBag, Shirt, Gem, Glasses, Scissors, Sparkles,
  House, Lightbulb, Droplet, Wifi, Smartphone, Tv, Wrench, Receipt,
  Users, Baby, Heart, PawPrint, Flower2, TreePine, Umbrella,
  Gamepad2, Film, Music, Ticket, Camera, Palette,
  Pill, Stethoscope, Dumbbell, Cigarette,
  BookOpen, GraduationCap, Briefcase, Laptop,
  Gift, Percent, Package, Wallet, PiggyBank, HandCoins, Landmark, Shield, Plus,
};

export type CategoryLookInput = { id?: string; systemKey: string | null; icon?: string | null };

/** CSS colour of a category's pigment, for its bars (Thống kê, ngân sách). */
export function categoryColor(c: CategoryLookInput): string {
  return `var(--cat-${categoryLook(c).pigment})`;
}

/**
 * Category mark in the ledger's left gutter: an 18px glyph in its category's pigment on a small tile of the
 * same pigment's wash. A category with no glyph (custom, none picked) shows its first letter in serif italic.
 */
export default function CategoryIcon({ id, systemKey, name, icon }: CategoryLookInput & { name: string }) {
  const { glyph, pigment } = categoryLook({ id, systemKey, icon });
  const Icon = glyph ? GLYPH_ICONS[glyph] : undefined;
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-md text-row italic leading-none"
      style={{ color: `var(--cat-${pigment})`, backgroundColor: `var(--cat-${pigment}-wash)` }}
    >
      {Icon ? <Icon size={18} strokeWidth={1.5} /> : name.trim().charAt(0).toLocaleUpperCase("vi") || "?"}
    </span>
  );
}
