"use client";

import { Check } from "lucide-react";
import { GLYPH_ICONS } from "@/components/ui/CategoryIcon";
import { GLYPHS, PIGMENTS, type Glyph, type Pigment } from "@/lib/category-look";

const PIGMENT_NAMES: Record<Pigment, string> = {
  red: "Đỏ", orange: "Cam", amber: "Vàng", olive: "Ô liu", green: "Xanh lá", teal: "Xanh ngọc",
  blue: "Xanh dương", indigo: "Chàm", plum: "Tím", rose: "Hồng", brown: "Nâu", slate: "Xám",
};

// a row that scrolls sideways under the sheet's padding, so the picker stays a few lines tall
const STRIP = "-mx-6 mt-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none]";
const swatch = "press flex size-11 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * Colour and glyph for a category. null means "not chosen": the colour then comes from the category id
 * (the same on every load) and the glyph from the system default or the name's first letter.
 */
export default function LookPicker({
  glyph,
  pigment,
  shown,
  fallbackGlyph = null,
  onChange,
}: {
  glyph: Glyph | null;
  pigment: Pigment | null;
  /** the pigment drawn when none is chosen */
  shown: Pigment;
  /** the glyph drawn when none is chosen (a system category's own), else the name's first letter */
  fallbackGlyph?: Glyph | null;
  onChange: (glyph: Glyph | null, pigment: Pigment | null) => void;
}) {
  const p = pigment ?? shown;
  const Fallback = fallbackGlyph ? GLYPH_ICONS[fallbackGlyph] : null;
  return (
    <>
      <div className="mt-5">
        <p className="label" id="look-colour">Màu</p>
        <div role="group" aria-labelledby="look-colour" className={STRIP + " flex gap-1.5"}>
          <button
            type="button"
            aria-pressed={pigment === null}
            onClick={() => onChange(glyph, null)}
            className={`${swatch} w-auto shrink-0 px-3 font-mono text-[0.75rem] ${pigment === null ? "bg-ink text-paper" : "border border-rule-strong text-muted"}`}
          >
            Tự động
          </button>
          {PIGMENTS.map((x) => (
            <button
              key={x}
              type="button"
              aria-label={PIGMENT_NAMES[x]}
              aria-pressed={pigment === x}
              onClick={() => onChange(glyph, x)}
              className={`${swatch} shrink-0`}
              style={{ backgroundColor: `var(--cat-${x}-wash)`, color: `var(--cat-${x})`, boxShadow: pigment === x ? `inset 0 0 0 2px var(--cat-${x})` : undefined }}
            >
              <span aria-hidden className="block size-5 rounded-full" style={{ backgroundColor: `var(--cat-${x})` }}>
                {pigment === x && <Check size={20} strokeWidth={2.5} className="text-raised" />}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-5">
        <p className="label" id="look-glyph">Biểu tượng</p>
        <div role="group" aria-labelledby="look-glyph" className={STRIP + " grid grid-flow-col grid-rows-3 gap-1.5"}>
          <button
            type="button"
            aria-pressed={glyph === null}
            aria-label={Fallback ? "Mặc định" : "Không có, dùng chữ cái đầu"}
            onClick={() => onChange(null, pigment)}
            className={`${swatch} font-serif text-row italic`}
            style={glyph === null ? { backgroundColor: `var(--cat-${p}-wash)`, color: `var(--cat-${p})`, boxShadow: `inset 0 0 0 2px var(--cat-${p})` } : { color: "var(--muted)" }}
          >
            {Fallback ? <Fallback aria-hidden size={20} strokeWidth={1.5} /> : "Aa"}
          </button>
          {GLYPHS.filter((g) => g !== fallbackGlyph).map((g) => {
            const Icon = GLYPH_ICONS[g];
            const on = glyph === g;
            return (
              <button
                key={g}
                type="button"
                aria-label={g}
                aria-pressed={on}
                onClick={() => onChange(g, pigment)}
                className={swatch}
                style={on ? { backgroundColor: `var(--cat-${p}-wash)`, color: `var(--cat-${p})`, boxShadow: `inset 0 0 0 2px var(--cat-${p})` } : { color: "var(--ink)" }}
              >
                <Icon aria-hidden size={20} strokeWidth={1.5} />
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
