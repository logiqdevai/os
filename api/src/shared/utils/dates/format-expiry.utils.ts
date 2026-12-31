/**
 * Human date and time for "this link expires on …" in emails, in the organization's timezone, e.g.
 * `14 Jan 2027, 15:30 (Europe/Athens)`. Falls back to UTC for an unknown timezone.
 */
export function formatExpiry(date: Date, timeZone: string | null | undefined): string {
    let tz = timeZone || 'UTC';
    try {
        new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    } catch {
        tz = 'UTC';
    }
    const text = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(date);
    return `${text} (${tz})`;
}
