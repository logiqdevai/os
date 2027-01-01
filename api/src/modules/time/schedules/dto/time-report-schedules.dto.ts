import { z } from 'zod';
import { TimeReportFrequency } from 'generated/prisma';

export const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Report keys a schedule can send; each is the hours summary grouped differently plus the entries CSV. */
export const SCHEDULE_REPORTS = [
    { key: 'hours_by_project', label: 'Hours by project', group_by: 'project' },
    { key: 'hours_by_customer', label: 'Hours by customer', group_by: 'customer' },
    { key: 'hours_by_employee', label: 'Hours by person', group_by: 'member' },
    { key: 'hours_by_activity', label: 'Hours by activity', group_by: 'activity' },
] as const;

export const ScheduleSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Name of the schedule; used in the e-mail subject.'),
    report_key: z.enum(SCHEDULE_REPORTS.map((r) => r.key) as [string, ...string[]]).meta({ description: 'Which report to send: `hours_by_project`, `hours_by_customer`, `hours_by_employee` or `hours_by_activity`.', example: 'hours_by_project' }),
    filters: z.object({
        scope: z.enum(['mine', 'team', 'all']).optional().describe('Whose time to include, capped at the creator\'s read permission at send time. `all` needs `time.entries.read_all`.'),
        project_id: z.string().uuid().optional().describe('Only time on this project.'),
        company_id: z.string().uuid().optional().describe('Only time for this customer.'),
        membership_id: z.string().uuid().optional().describe('Only time of this member.'),
        billable: z.boolean().optional().describe('`true` for billable time only, `false` for non-billable only.'),
    }).default({}).describe('Filters applied to every run. Defaults to no filters.'),
    frequency: z.nativeEnum(TimeReportFrequency).describe('`DAILY` (reports yesterday), `WEEKLY` (the previous Monday–Sunday) or `MONTHLY` (the previous calendar month).'),
    day_of_week: z.number().int().min(1).max(7).optional().describe('Weekday to send on for `WEEKLY`: 1 = Monday … 7 = Sunday. Required for weekly schedules.'),
    day_of_month: z.number().int().min(1).max(28).optional().describe('Day of the month to send on for `MONTHLY` (1–28). Required for monthly schedules.'),
    time_of_day: z.string().regex(HHMM).default('08:00').meta({ description: 'Local send time (`HH:mm`, 24-hour) in `timezone`. Default `08:00`.', example: '08:00' }),
    timezone: z.string().min(1).max(60).default('UTC').meta({ description: 'IANA time zone for the send time and the report period. Default `UTC`.', example: 'Europe/Athens' }),
    recipient_membership_ids: z.array(z.string().uuid()).max(50).default([]).describe('Members who receive the report (in-app notification and e-mail), up to 50.'),
    recipient_emails: z.array(z.string().email()).max(50).default([]).describe('Other e-mail addresses that receive the report, up to 50.'),
    is_active: z.boolean().default(true).describe('`false` pauses the schedule. Default `true`.'),
});

export type ScheduleInput = z.infer<typeof ScheduleSchema>;

export const UpdateScheduleSchema = ScheduleSchema.partial();
