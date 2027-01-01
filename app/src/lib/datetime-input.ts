const pad = (n: number) => String(n).padStart(2, "0");

/** `YYYY-MM-DD` in local time, for `<input type="date">`. */
export const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** `YYYY-MM-DDTHH:mm` in local time, for `<input type="datetime-local">`. Empty when there is no valid date. */
export function toDateTimeInput(value: Date | string | null | undefined) {
    if (!value) return "";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "" : `${toDateInput(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** `YYYY-MM-DD` in UTC, the form the API uses for calendar days. */
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Today as `YYYY-MM-DD` (UTC). */
export const todayIso = () => isoDate(new Date());
