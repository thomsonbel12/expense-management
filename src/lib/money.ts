// Amount grammar: number + optional unit (k|nghìn|ngàn = x1.000, tr|triệu = x1.000.000),
// `XtrY` = X + 0.Y million, trailing `rưỡi` adds half a unit. A number followed by % is not an amount.

const NUMBER = String.raw`\d+(?:[.,]\d+)*`;
const BODY = String.raw`(${NUMBER})\s*(?:(tr|triệu)(\d{1,2})?|(k|nghìn|ngàn))?(\s*rưỡi)?(?:\s*(?:đ|vnđ|vnd))?`;
const FULL = new RegExp(String.raw`^\s*${BODY}\s*$`, "iu");
const SCAN = new RegExp(
  String.raw`(?<![\p{L}\d.,])${BODY}(?![\p{L}\d%]|\s*%|[.,]\d)`,
  "giu",
);

const THOUSANDS = /^\d{1,3}(?:[.,]\d{3})+$/;
const DECIMAL = /^\d+[.,]\d{1,2}$/;

function evaluate(m: RegExpMatchArray): { value: number; hasUnit: boolean } | null {
  const [, num, million, afterTr, thousand, half] = m;
  const hasUnit = Boolean(million || thousand);
  let base: number;
  if (/^\d+$/.test(num) || THOUSANDS.test(num)) {
    // plain integer; with a unit, `1,500tr` style thousands are still thousands
    base = Number(num.replace(/[.,]/g, ""));
  } else if (hasUnit && DECIMAL.test(num)) {
    base = Number(num.replace(",", "."));
  } else {
    return null;
  }
  const unit = million ? 1_000_000 : thousand ? 1_000 : 1;
  if (half && !hasUnit) return null;
  let value = base * unit;
  if (afterTr) value += Number(`0.${afterTr}`) * 1_000_000;
  if (half) value += unit / 2;
  value = Math.round(value);
  return Number.isSafeInteger(value) && value > 0 ? { value, hasUnit } : null;
}

export function parseVndAmount(token: string): number | null {
  const m = token.match(FULL);
  return m ? (evaluate(m)?.value ?? null) : null;
}

export function extractAmount(text: string): number | null {
  for (const m of text.matchAll(SCAN)) {
    const r = evaluate(m);
    // a bare small number ("3 người") is not a money amount
    if (r && (r.hasUnit || r.value >= 1000)) return r.value;
  }
  return null;
}

export function formatVnd(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const digits = String(Math.abs(Math.round(amount)));
  return `${sign}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}đ`;
}

export function formatVndShort(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const trim = (n: number) => String(Math.round(n * 10) / 10);
  if (abs >= 1_000_000) return `${sign}${trim(abs / 1_000_000)}tr`;
  if (abs >= 1_000) return `${sign}${trim(abs / 1_000)}k`;
  return `${sign}${abs}`;
}
