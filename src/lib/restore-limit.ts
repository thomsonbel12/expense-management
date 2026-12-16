/**
 * Restore uploads above this are refused before parsing (client and server). Vercel takes
 * request bodies up to 4.5 MB, and the server action's form data adds a little on top.
 */
export const MAX_RESTORE_BYTES = 4 * 1024 * 1024;

export const RESTORE_TOO_BIG = "File lớn quá 4 MB, không khôi phục được";
