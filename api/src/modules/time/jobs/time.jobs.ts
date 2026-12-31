import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LeaveRequestStatus, MembershipStatus, ModuleKey, NotificationCategory, TimesheetStatus, TimeTrackingSettings } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { systemContext } from '@/modules/notifications/utils/system-context';
import { TimeSuggestionsService } from '../suggestions/time-suggestions.service';
import { addDays, isoDate, toDateOnly } from '../common/time-dates';

/** Members need this key to log their own time; only they are reminded or get suggestions. */
const LOG_OWN = 'time.entries.create_own';
const DEFAULT_REMINDER_TIME = '17:00';
/** Reminders go out during this many minutes after the reminder time (the job runs every 15 minutes). */
const REMINDER_WINDOW_MINUTES = 60;
/** Local hour at which the daily suggestion scan runs. */
const SUGGESTION_HOUR = 6;
const DEFAULT_REMINDER_DAYS = [1, 2, 3, 4, 5];
const WEEKDAY: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

type Org = { id: string; default_timezone: string; settings: TimeTrackingSettings };

/** Local calendar date, ISO weekday (1 = Monday … 7 = Sunday) and minutes since midnight in `timeZone`. */
export function localClock(now: Date, timeZone: string) {
    let parts: Intl.DateTimeFormatPart[];
    try {
        parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(now);
    } catch {
        parts = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(now);
    }
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return {
        date: toDateOnly(`${get('year')}-${get('month')}-${get('day')}`),
        weekday: WEEKDAY[get('weekday')] ?? 1,
        minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute')),
    };
}

const toMinutes = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
};

/**
 * 18 §4–§5 — the time settings that act on a schedule, in each organization's own timezone:
 * - `missing_time_reminder_*`: on the chosen weekdays (Mon–Fri when none are chosen), at the reminder time (17:00 when
 *   unset), members who can log time and logged nothing that day (and are not on approved leave) get a REMINDER notification.
 * - `submission_reminder_*`: at the same time, owners of timesheets still open or rejected `offset_days` after the period
 *   ended get a REMINDER to submit them.
 * - `ai_suggestions_enabled`: every morning, suggestions (calendar capture when on, task activity) are generated for every
 *   member who can log time; members with new ones are told to review them.
 * Notifications go through 14 Notifications (in-app plus the member's channels); idempotency keys make each one go out
 * once per member and day (or per timesheet), so overlapping runs and several instances never send twice.
 */
@Injectable()
export class TimeJobs {
    private readonly logger = new Logger(TimeJobs.name);
    private running = { reminders: false, suggestions: false };

    constructor(
        private readonly prisma: PrismaService,
        private readonly authorization: AuthorizationService,
        private readonly notifications: NotificationsService,
        private readonly suggestions: TimeSuggestionsService,
    ) { }

    @Cron(CronExpression.EVERY_10_MINUTES)
    async reminders() {
        if (this.running.reminders) return;
        this.running.reminders = true;
        try {
            const now = new Date();
            for (const org of await this.organizations({ OR: [{ missing_time_reminder_enabled: true }, { submission_reminder_enabled: true }] })) {
                const clock = localClock(now, org.default_timezone);
                const at = toMinutes(org.settings.missing_time_reminder_time ?? DEFAULT_REMINDER_TIME);
                if (clock.minutes < at || clock.minutes >= at + REMINDER_WINDOW_MINUTES) continue;
                try {
                    if (org.settings.missing_time_reminder_enabled) await this.missingTime(org, clock.date, clock.weekday);
                    if (org.settings.submission_reminder_enabled) await this.submission(org, clock.date);
                } catch (error) {
                    this.logger.warn(`time reminders failed for ${org.id}: ${(error as Error).message}`);
                }
            }
        } finally {
            this.running.reminders = false;
        }
    }

    @Cron(CronExpression.EVERY_HOUR)
    async dailySuggestions() {
        if (this.running.suggestions) return;
        this.running.suggestions = true;
        try {
            const now = new Date();
            for (const org of await this.organizations({ ai_suggestions_enabled: true })) {
                const clock = localClock(now, org.default_timezone);
                if (Math.floor(clock.minutes / 60) !== SUGGESTION_HOUR) continue;
                try {
                    await this.generateFor(org, clock.date);
                } catch (error) {
                    this.logger.warn(`time suggestions failed for ${org.id}: ${(error as Error).message}`);
                }
            }
        } finally {
            this.running.suggestions = false;
        }
    }

    /** Members who logged nothing on `day` (a reminder weekday), are not on approved leave and can log their own time. */
    async missingTime(org: Org, day: Date, weekday: number) {
        const days = org.settings.missing_time_reminder_days.length ? org.settings.missing_time_reminder_days : DEFAULT_REMINDER_DAYS;
        if (!days.includes(weekday)) return 0;
        const members = await this.prisma.membership.findMany({ where: { organization_id: org.id, status: MembershipStatus.ACTIVE, type: 'INTERNAL' }, select: { id: true } });
        if (!members.length) return 0;
        const ids = members.map((m) => m.id);
        const [logged, onLeave] = await Promise.all([
            this.prisma.timeEntry.findMany({ where: { organization_id: org.id, membership_id: { in: ids }, date: day, deleted_at: null }, select: { membership_id: true }, distinct: ['membership_id'] }),
            this.prisma.leaveRequest.findMany({ where: { status: LeaveRequestStatus.APPROVED, start_date: { lte: day }, end_date: { gte: day }, employee: { organization_id: org.id, membership_id: { in: ids } } }, select: { employee: { select: { membership_id: true } } } }),
        ]);
        const skip = new Set([...logged.map((e) => e.membership_id), ...onLeave.map((l) => l.employee.membership_id)]);
        const recipients = await this.canLog(org.id, ids.filter((id) => !skip.has(id)));
        const date = isoDate(day);
        for (const id of recipients) {
            await this.notifications.notify(systemContext(org.id), {
                recipient_membership_ids: [id], event_key: 'time.reminder.missing_time', module: ModuleKey.TIME_TRACKING, category: NotificationCategory.REMINDER, audience_reason: 'recipient',
                title: 'You have not logged any time today', body: 'Log your hours for today so your timesheet stays complete.', link: '/time',
                idempotency_key: `time.missing_time:${id}:${date}`, data: { date },
            });
        }
        return recipients.length;
    }

    /** Timesheets still open or rejected `submission_reminder_offset_days` (or more, up to two weeks) after their period ended. */
    async submission(org: Org, today: Date) {
        const due = addDays(today, -org.settings.submission_reminder_offset_days);
        const sheets = await this.prisma.timesheet.findMany({
            where: {
                organization_id: org.id, status: { in: [TimesheetStatus.OPEN, TimesheetStatus.REJECTED] }, period_end: { lt: due, gte: addDays(due, -14) },
                membership: { status: MembershipStatus.ACTIVE },
            },
            select: { id: true, membership_id: true, period_start: true, period_end: true, status: true },
        });
        const allowed = new Set(await this.canLog(org.id, [...new Set(sheets.map((s) => s.membership_id))]));
        let sent = 0;
        for (const s of sheets) {
            if (!allowed.has(s.membership_id)) continue;
            const period = `${isoDate(s.period_start)} – ${isoDate(s.period_end)}`;
            await this.notifications.notify(systemContext(org.id), {
                recipient_membership_ids: [s.membership_id], event_key: 'time.reminder.submit_timesheet', module: ModuleKey.TIME_TRACKING, category: NotificationCategory.REMINDER, audience_reason: 'recipient',
                title: s.status === TimesheetStatus.REJECTED ? `Fix and resubmit your timesheet for ${period}` : `Submit your timesheet for ${period}`,
                link: `/time/timesheets/${s.id}`, requires_action: true, idempotency_key: `time.submit_timesheet:${s.id}:${s.status}`, data: { timesheet_id: s.id },
            });
            sent++;
        }
        return sent;
    }

    /** Daily scan of yesterday and today for every member who can log time; members with new suggestions are told. */
    async generateFor(org: Org, today: Date) {
        const members = await this.prisma.membership.findMany({ where: { organization_id: org.id, status: MembershipStatus.ACTIVE, type: 'INTERNAL' }, select: { id: true } });
        const date = isoDate(today);
        let total = 0;
        for (const id of await this.canLog(org.id, members.map((m) => m.id))) {
            const { created } = await this.suggestions.scan(org.id, id, addDays(today, -1), today);
            if (!created) continue;
            total += created;
            await this.notifications.notify(systemContext(org.id), {
                recipient_membership_ids: [id], event_key: 'time.suggestions.ready', module: ModuleKey.TIME_TRACKING, category: NotificationCategory.REMINDER, audience_reason: 'recipient',
                title: `${created} time suggestion${created === 1 ? '' : 's'} to review`, body: 'Accept, edit or dismiss them to fill in your timesheet.', link: '/time/suggestions',
                idempotency_key: `time.suggestions_ready:${id}:${date}`, data: { created, date },
            });
        }
        return total;
    }

    /** Active organizations with Time Tracking on whose settings match `where`. */
    private async organizations(where: Record<string, unknown>): Promise<Org[]> {
        const rows = await this.prisma.timeTrackingSettings.findMany({
            where: { ...where, organization: { deleted_at: null, modules: { none: { module: ModuleKey.TIME_TRACKING, enabled: false } } } },
            include: { organization: { select: { id: true, default_timezone: true } } },
        });
        return rows.map(({ organization, ...settings }) => ({ id: organization.id, default_timezone: organization.default_timezone || 'UTC', settings: settings as TimeTrackingSettings }));
    }

    /** The members (of `ids`) who hold the key to log their own time, through the central authorization service. */
    private async canLog(organizationId: string, ids: string[]) {
        const out: string[] = [];
        for (const id of ids) {
            const ctx = await this.authorization.contextFor({ organization_id: organizationId, membership_id: id, channel: 'automation' });
            if (ctx.can(LOG_OWN)) out.push(id);
        }
        return out;
    }
}
