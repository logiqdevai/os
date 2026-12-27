import { z } from 'zod';

/**
 * 06 §3 recurring tasks — the repeat rule of a task. The schedule itself is a 20 §7 ScheduledJob hosted by the
 * Automation Engine (module TASKS, key `tasks.recurrence.<task id>`, rule in `payload.rule`); each occurrence creates a
 * copy of the task linked through `Task.recurring_template_task_id`.
 *
 * Dates are calendar days (YYYY-MM-DD) in the rule's timezone. The job fires at `time` on the candidate days (cron);
 * `isOccurrence` decides whether a day is really due (every N days / weeks / months, month-end clamping, start / end).
 */
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');

export const TaskRecurrenceRuleSchema = z
    .object({
        frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']).describe('DAILY, WEEKLY (on weekdays) or MONTHLY (on a day of the month)'),
        interval: z.number().int().min(1).max(365).default(1).describe('Every N days / weeks / months'),
        weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional().describe('WEEKLY: days of the week, 0 = Sunday … 6 = Saturday (default: the weekday of starts_on)'),
        month_day: z.number().int().min(1).max(31).optional().describe('MONTHLY: day of the month; 29–31 fall on the last day in shorter months (default: the day of starts_on)'),
        starts_on: ymd.describe('First day a copy can be created'),
        ends_on: ymd.nullable().optional().describe('Last day a copy can be created (null = no end date)'),
        count: z.number().int().min(1).max(1000).nullable().optional().describe('Stop after this many copies (null = no limit)'),
        time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM').default('08:00').describe('Time of day the copy is created'),
        timezone: z.string().min(1).max(64).optional().describe('IANA timezone (default: the organization timezone)'),
    })
    .refine((r) => !r.ends_on || r.ends_on >= r.starts_on, { path: ['ends_on'], message: 'The end date is before the start date' });

export type TaskRecurrenceRuleInput = z.input<typeof TaskRecurrenceRuleSchema>;
/** Normalized rule as stored in the job payload (defaults filled in). */
export interface TaskRecurrenceRule {
    frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY';
    interval: number;
    weekdays: number[];
    month_day: number;
    starts_on: string;
    ends_on: string | null;
    count: number | null;
    time: string;
    timezone: string;
}

export const RECURRENCE_HANDLER = 'tasks.recurrence.create_instance';
export const recurrenceJobKey = (taskId: string) => `tasks.recurrence.${taskId}`;

// --- Calendar-day arithmetic on YYYY-MM-DD strings (UTC midnight, no DST issues) ---------------------

const toUtc = (d: string) => new Date(`${d}T00:00:00Z`);
const fromUtc = (d: Date) => d.toISOString().slice(0, 10);
export const addDaysYmd = (d: string, n: number) => fromUtc(new Date(toUtc(d).getTime() + n * 86_400_000));
const daysBetween = (a: string, b: string) => Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86_400_000);
const weekday = (d: string) => toUtc(d).getUTCDay();
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Calendar day of an instant in a timezone. */
export function ymdInZone(at: Date, timezone: string): string {
    try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
    } catch {
        return fromUtc(at);
    }
}

export function isValidTimezone(tz: string) {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
        return true;
    } catch {
        return false;
    }
}

/** Fill the defaults that depend on the start day. */
export function normalizeRule(input: z.output<typeof TaskRecurrenceRuleSchema>, timezone: string): TaskRecurrenceRule {
    const startDay = Number(input.starts_on.slice(8, 10));
    return {
        frequency: input.frequency,
        interval: input.interval,
        weekdays: input.frequency === 'WEEKLY' ? [...new Set(input.weekdays?.length ? input.weekdays : [weekday(input.starts_on)])].sort() : [],
        month_day: input.month_day ?? startDay,
        starts_on: input.starts_on,
        ends_on: input.ends_on ?? null,
        count: input.count ?? null,
        time: input.time,
        timezone,
    };
}

/** Is `day` an occurrence of the rule (ignoring the count limit)? */
export function isOccurrence(rule: TaskRecurrenceRule, day: string): boolean {
    if (day < rule.starts_on) return false;
    if (rule.ends_on && day > rule.ends_on) return false;
    if (rule.frequency === 'DAILY') return daysBetween(rule.starts_on, day) % rule.interval === 0;
    if (rule.frequency === 'WEEKLY') {
        if (!rule.weekdays.includes(weekday(day))) return false;
        // Weeks start on Monday; "every 2 weeks" counts from the week of starts_on.
        const monday = (d: string) => addDaysYmd(d, -((weekday(d) + 6) % 7));
        return (daysBetween(monday(rule.starts_on), monday(day)) / 7) % rule.interval === 0;
    }
    const [sy, sm] = [Number(rule.starts_on.slice(0, 4)), Number(rule.starts_on.slice(5, 7)) - 1];
    const [y, m, d] = [Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))];
    const months = (y - sy) * 12 + (m - sm);
    if (months % rule.interval !== 0) return false;
    return d === Math.min(rule.month_day, daysInMonth(y, m));
}

/** Next `limit` occurrence days on or after `from` (bounded search: five years). */
export function nextOccurrences(rule: TaskRecurrenceRule, from: string, limit = 5, remaining: number | null = null): string[] {
    const out: string[] = [];
    const max = remaining === null ? limit : Math.min(limit, Math.max(0, remaining));
    let day = from < rule.starts_on ? rule.starts_on : from;
    for (let i = 0; i < 366 * 5 && out.length < max; i++, day = addDaysYmd(day, 1)) {
        if (rule.ends_on && day > rule.ends_on) break;
        if (isOccurrence(rule, day)) out.push(day);
    }
    return out;
}

/** Cron that fires at `time` on every candidate day; the handler filters with `isOccurrence`. */
export function cronFor(rule: TaskRecurrenceRule): string {
    const [h, m] = rule.time.split(':').map(Number);
    if (rule.frequency === 'WEEKLY') return `${m} ${h} * * ${rule.weekdays.join(',')}`;
    if (rule.frequency === 'MONTHLY') return rule.month_day <= 28 ? `${m} ${h} ${rule.month_day} * *` : `${m} ${h} 28-31 * *`;
    return `${m} ${h} * * *`;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

/** Human summary, e.g. "Every 2 weeks on Monday, Thursday". */
export function describeRule(rule: TaskRecurrenceRule): string {
    const every = (unit: string) => (rule.interval === 1 ? `Every ${unit}` : `Every ${rule.interval} ${unit}s`);
    let text = rule.frequency === 'DAILY' ? every('day') : rule.frequency === 'WEEKLY' ? `${every('week')} on ${rule.weekdays.map((d) => DAY_NAMES[d]).join(', ')}` : `${every('month')} on the ${ordinal(rule.month_day)}`;
    if (rule.ends_on) text += `, until ${rule.ends_on}`;
    if (rule.count) text += `, ${rule.count} times`;
    return text;
}
