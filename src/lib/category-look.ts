/**
 * A category's look: a glyph and a pigment (tokens cat-<pigment> and cat-<pigment>-wash).
 * Stored in categories.icon as "<glyph>:<pigment>"; either half may be empty ("Coffee:", ":teal", "").
 * Anything else there (the emoji the first migrations seeded) is ignored.
 */
export const PIGMENTS = ["red", "orange", "amber", "olive", "green", "teal", "blue", "indigo", "plum", "rose", "brown", "slate"] as const;
export type Pigment = (typeof PIGMENTS)[number];

/** lucide icon names offered in the picker, roughly grouped (CategoryIcon maps each to its component) */
export const GLYPHS = [
  "Utensils", "Coffee", "CupSoda", "Pizza", "Sandwich", "IceCreamCone", "Beer", "Wine",
  "Fuel", "Car", "Bike", "Bus", "TrainFront", "Plane", "ParkingMeter",
  "ShoppingCart", "ShoppingBag", "Shirt", "Gem", "Glasses", "Scissors", "Sparkles",
  "House", "Lightbulb", "Droplet", "Wifi", "Smartphone", "Tv", "Wrench", "Receipt",
  "Users", "Baby", "Heart", "PawPrint", "Flower2", "TreePine", "Umbrella",
  "Gamepad2", "Film", "Music", "Ticket", "Camera", "Palette",
  "Pill", "Stethoscope", "Dumbbell", "Cigarette",
  "BookOpen", "GraduationCap", "Briefcase", "Laptop",
  "Gift", "Percent", "Package", "Wallet", "PiggyBank", "HandCoins", "Landmark", "Shield", "Plus",
] as const;
export type Glyph = (typeof GLYPHS)[number];

// system_key → default look (DESIGN.md "Category colours")
const SYSTEM: Record<string, [Glyph, Pigment]> = {
  an_uong: ["Utensils", "red"],
  di_lai: ["Fuel", "blue"],
  mua_sam: ["ShoppingCart", "plum"],
  nha_o: ["House", "brown"],
  dien_nuoc: ["Lightbulb", "amber"],
  gia_dinh: ["Users", "rose"],
  giai_tri: ["Gamepad2", "indigo"],
  suc_khoe: ["Pill", "teal"],
  hoc_tap: ["BookOpen", "olive"],
  lai_di_vay: ["Percent", "orange"],
  khac_chi: ["Package", "slate"],
  luong: ["Wallet", "green"],
  lai_tiet_kiem: ["PiggyBank", "green"],
  lai_cho_muon: ["HandCoins", "teal"],
  thuong: ["Gift", "amber"],
  khac_thu: ["Plus", "green"],
};

const isGlyph = (s: string): s is Glyph => (GLYPHS as readonly string[]).includes(s);
const isPigment = (s: string): s is Pigment => (PIGMENTS as readonly string[]).includes(s);

/** The glyph and pigment the user chose, each null when not chosen (or not one we offer). */
export function parseLook(icon: string | null | undefined): { glyph: Glyph | null; pigment: Pigment | null } {
  const [g = "", p = ""] = (icon ?? "").split(":");
  return { glyph: isGlyph(g) ? g : null, pigment: isPigment(p) ? p : null };
}

export function formatLook(glyph: Glyph | null, pigment: Pigment | null): string {
  return `${glyph ?? ""}:${pigment ?? ""}`;
}

/** True for a value the picker can produce (server-side check before saving). */
export function isValidLook(icon: string): boolean {
  const [g, p, ...rest] = icon.split(":");
  return rest.length === 0 && p !== undefined && (g === "" || isGlyph(g)) && (p === "" || isPigment(p));
}

/** Stable pick from the category id: the same colour on every load, without storing it. */
export function pigmentFromId(id: string): Pigment {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return PIGMENTS[Math.abs(h) % PIGMENTS.length];
}

/** What is drawn: the chosen glyph or the system default (null: the name's initial), and a pigment always. */
export function categoryLook(c: { id?: string; systemKey: string | null; icon?: string | null }): { glyph: Glyph | null; pigment: Pigment } {
  const chosen = parseLook(c.icon);
  const sys = c.systemKey ? SYSTEM[c.systemKey] : undefined;
  return {
    glyph: chosen.glyph ?? sys?.[0] ?? null,
    pigment: chosen.pigment ?? sys?.[1] ?? (c.id ? pigmentFromId(c.id) : "slate"),
  };
}
