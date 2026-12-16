/** Same as the receipts bucket's file_size_limit (migration 0005). */
export const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;

/** A receipt goes to the AI only if it is a JPEG (the app always uploads one) within the limit. */
export function isAcceptableReceipt(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes.length <= MAX_RECEIPT_BYTES && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
