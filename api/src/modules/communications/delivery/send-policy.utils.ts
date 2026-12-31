import { DateTime } from 'luxon';

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

const minutesOf = (hhmm: string) => {
    const m = HHMM.exec(hhmm);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * Quiet hours (11 "Scheduling", CommSettings.quiet_hours_start / _end): when `now` falls inside the window in `timezone`, the
 * moment the window ends; otherwise null. The window may cross midnight (21:00 → 08:00). Equal start and end = no window.
 */
export function quietHoursEnd(now: Date, start: string | null | undefined, end: string | null | undefined, timezone: string | null | undefined): Date | null {
    if (!start || !end) return null;
    const s = minutesOf(start);
    const e = minutesOf(end);
    if (s === null || e === null || s === e) return null;
    let local = DateTime.fromJSDate(now, { zone: timezone || 'UTC' });
    if (!local.isValid) local = DateTime.fromJSDate(now, { zone: 'UTC' });
    const cur = local.hour * 60 + local.minute;
    const inside = s < e ? cur >= s && cur < e : cur >= s || cur < e;
    if (!inside) return null;
    // The end of the window: later today, or tomorrow when the window crosses midnight and we are before midnight.
    let endAt = local.set({ hour: Math.floor(e / 60), minute: e % 60, second: 0, millisecond: 0 });
    if (endAt <= local) endAt = endAt.plus({ days: 1 });
    return endAt.toJSDate();
}
