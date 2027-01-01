/** Helpers for calendar days, stored as UTC midnight (`@db.Date` columns) and sent as `YYYY-MM-DD`. */

export const DAY_MS = 86_400_000;

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const startOfUtcDay = (d: Date = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Today at 00:00 UTC. */
export const todayUtc = () => startOfUtcDay();

export const addDays = (d: Date, days: number) => new Date(d.getTime() + days * DAY_MS);

/** `YYYY-MM-DD` */
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** `YYYY-MM` */
export const monthKey = (d: Date) => d.toISOString().slice(0, 7);

export const WEEKDAY_NUMBER: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export const isoDateOrNull = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
