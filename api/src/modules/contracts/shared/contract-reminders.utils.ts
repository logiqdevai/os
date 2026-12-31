/** ContractType.reminder_windows_days default (schema default), also used for contracts without a type. */
export const DEFAULT_REMINDER_WINDOWS = [90, 60, 30, 14, 7];

/** Windows of a type, largest first, deduplicated (empty = no reminders, nothing becomes EXPIRING). */
export function reminderWindows(type: { reminder_windows_days: number[] } | null | undefined): number[] {
    const list = type ? type.reminder_windows_days : DEFAULT_REMINDER_WINDOWS;
    return [...new Set(list.filter((n) => Number.isInteger(n) && n >= 0))].sort((a, b) => b - a);
}

/**
 * The smallest window the date has entered that was not reminded yet, or null. `last` is the smallest window already
 * reminded for this date (null = none). One reminder per run: a contract first seen 10 days before its end gets the
 * 14-day reminder, not every window above it.
 */
export function dueWindow(windows: number[], daysLeft: number, last: number | null): number | null {
    if (daysLeft < 0) return null;
    const due = windows.filter((w) => w >= daysLeft && (last === null || w < last));
    return due.length ? Math.min(...due) : null;
}
