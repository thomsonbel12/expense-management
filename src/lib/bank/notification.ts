/**
 * Reads a bank / e-wallet notification ("Biến động số dư") pasted by an iPhone Shortcut.
 * The signed amount is the movement: "-50,000 VND", "GD: +1.200.000VND", "So tien: -50,000 VND".
 * The balance ("SD", "Số dư") carries no sign, so it is never taken for the movement.
 */
export type BankMovement = { kind: "expense" | "income"; amount: number };

// OTPs, ads and offers name amounts too ("giảm 50.000đ"): with no signed movement they are not transactions
const NOT_A_TXN = /(?<![\p{L}\d])(otp|mã xác (thực|nhận)|ma xac (thuc|nhan)|khuyến mãi|khuyen mai|ưu đãi|uu dai|giảm giá|giam gia|voucher|hoàn tiền tới|quà tặng|qua tang)(?![\p{L}\d])/iu;

// \b is ASCII-only, so Vietnamese words are bounded by letter lookarounds
// a sign, then digits grouped by . or , (currency optional) or plain digits with a currency, so "+84912…" is no amount
const SIGNED = /(^|[^\d\w])([+-])\s?(\d{1,3}(?:[.,]\d{3})+(?=\s?(?:vnd|vnđ|đ|d)?(?![\p{L}\d]))|\d+(?=\s?(?:vnd|vnđ|đ|d)(?![\p{L}\d])))/iu;
// wallets write the movement in words: "Bạn vừa thanh toán 50.000đ", "Bạn đã nhận 200.000đ"
const WORDED = /(thanh toán|thanh toan|chuyển tiền|chuyen tien|đã chuyển|da chuyen|trừ|tru|nhận|nhan|cộng|cong)[^\d]{0,40}?(\d{1,3}(?:[.,]\d{3})+|\d+)\s?(vnd|vnđ|đ|d)(?![\p{L}\d])/iu;
const IN_WORDS = /^(nhận|nhan|cộng|cong)/iu;
// emails name the side apart from the amount: "Số tiền: 50,000 VND … Loại giao dịch: Ghi nợ"
const LABELLED = /(số tiền|so tien|amount)[^\d]{0,40}?(\d{1,3}(?:[.,]\d{3})+|\d+)\s?(vnd|vnđ|đ|d)?(?![\p{L}\d])/iu;
const DEBIT = /(?<![\p{L}\d])(ghi nợ|ghi no|debit(?:ed)?|trích nợ|trich no)(?![\p{L}\d])/iu;
const CREDIT = /(?<![\p{L}\d])(ghi có|ghi co|credit(?:ed)?|báo có|bao co)(?![\p{L}\d])/iu;

function toDong(digits: string): number {
  return Number(digits.replace(/[.,]/g, ""));
}

/** The movement in the text, or null when it is not a transaction notice (ads, OTP, nothing found). */
export function readBankNotification(text: string): BankMovement | null {
  const signed = SIGNED.exec(text);
  if (signed) {
    const amount = toDong(signed[3]);
    return amount > 0 ? { kind: signed[2] === "-" ? "expense" : "income", amount } : null;
  }
  if (NOT_A_TXN.test(text)) return null;
  const labelled = LABELLED.exec(text);
  const debit = DEBIT.test(text);
  const credit = CREDIT.test(text);
  if (labelled && debit !== credit) {
    const amount = toDong(labelled[2]);
    return amount > 0 ? { kind: debit ? "expense" : "income", amount } : null;
  }
  const worded = WORDED.exec(text);
  if (worded) {
    const amount = toDong(worded[2]);
    return amount > 0 ? { kind: IN_WORDS.test(worded[1]) ? "income" : "expense", amount } : null;
  }
  return null;
}

/** "ND: …" / "Nội dung: …" / "Description: …" / VCB's "Ref …": what the sender wrote, the best note we have. */
export function bankContent(text: string): string | null {
  const m =
    /(?:\bND|Nội dung(?: giao dịch| chuyển khoản)?|Noi dung(?: giao dich| chuyen khoan)?|Description|Mô tả|Mo ta)\s*[:：]\s*(.+?)(?:\s*[|\n]|$)/iu.exec(text) ??
    /\bRef\s+(\S.*?)(?:\s*[|\n]|$)/u.exec(text);
  if (!m) return null;
  // a MoMo payment or top-up reads "Ecom.EW….MOMO.<phone>.CashIn.<id>": say what it is instead
  const momo = /\bMOMO\.\d*\.?Cash(In|Out)\b/i.exec(m[1]);
  if (momo) return momo[1].toLowerCase() === "in" ? "Qua MoMo (nạp ví hoặc thanh toán)" : "Rút từ MoMo về";
  return m[1].trim().slice(0, 120) || null;
}

/** Lower case, no Vietnamese marks, đ → d: "Tiết Kiệm" and "TIET KIEM" read the same. */
export function plainVi(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/giu, "d").toLowerCase().replace(/\s+/g, " ");
}

/** The first of the user's words found in the notice (a transfer between their own accounts), or null. */
export function internalTransferWord(text: string, words: string[]): string | null {
  const plain = plainVi(text);
  return words.find((w) => plainVi(w).trim() !== "" && plain.includes(plainVi(w).trim())) ?? null;
}

/** "momo, Tiết kiệm\nNGUYEN VAN A" → ["momo", "tiết kiệm", "nguyen van a"]: trimmed, lower case, unique, at most 30. */
export function parseSkipWords(input: string): string[] {
  const words = input.split(/[,\n;]/).map((w) => w.trim().toLowerCase().replace(/\s+/g, " ")).filter((w) => w.length >= 2 && w.length <= 40);
  return [...new Set(words)].slice(0, 30);
}
