"use client";

import { useLayoutEffect, useRef } from "react";
import { caretAfterDigits, formatAmountInput } from "@/lib/money";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
};

/** Amount box that adds thousands dots while typing (`1000000` → `1.000.000`), keeping the caret in place. */
export default function MoneyInput({ value, onValueChange, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (caret.current === null || !el || document.activeElement !== el) return;
    el.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);

  return (
    <input
      inputMode="numeric"
      autoComplete="off"
      {...rest}
      ref={ref}
      value={value}
      onChange={(e) => {
        const raw = e.target.value;
        const next = formatAmountInput(raw, value);
        if (next !== raw) {
          const at = e.target.selectionStart ?? raw.length;
          const digitsBefore = raw.slice(0, at).replace(/\D/g, "").length;
          caret.current = caretAfterDigits(next, digitsBefore);
        }
        onValueChange(next);
      }}
    />
  );
}
