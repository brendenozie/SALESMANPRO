export const DAILY_BACKUP_INTERVAL_HOURS = 24;
export const DAILY_BACKUP_INTERVAL_MS =
  DAILY_BACKUP_INTERVAL_HOURS * 60 * 60 * 1000;
export const DAILY_BACKUP_CRON = "0 2 * * *";

export function getNextDailyBackupTime(now: number): Date {
  const next = new Date(now);
  next.setUTCHours(2, 0, 0, 0);

  if (next.getTime() <= now) {
    next.setUTCDate(next.getUTCDate() + 1);
  }

  return next;
}
