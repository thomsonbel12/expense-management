const BACKUP_NAME = /^(\d{4}-\d{2}-\d{2})\.json$/;

export const BACKUPS_KEPT = 4;

/** Path of one user's backup for a day: `<user_id>/<YYYY-MM-DD>.json` in the `backups` bucket. */
export function backupPath(userId: string, day: string): string {
  return `${userId}/${day}.json`;
}

/**
 * File names (in one user's backup folder) to delete so only the newest `keep` dated backups
 * remain. Names that are not `<YYYY-MM-DD>.json` are never touched.
 */
export function backupsToDelete(names: string[], keep: number = BACKUPS_KEPT): string[] {
  return names
    .filter((n) => BACKUP_NAME.test(n))
    .sort()
    .reverse()
    .slice(keep);
}
