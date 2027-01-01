import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { EventsService } from '@/shared/events/events.service';
import { AttendanceService } from './attendance/attendance.service';
import { personName, userSelect } from './common/people.utils';
import { backgroundContext } from '@/shared/authorization/utils/system-context.utils';
import { addDays, todayUtc, isoDate } from '../../shared/utils/dates/date.utils';

/** Same month and day; 29 February is celebrated on 28 February in other years. */
function isAnniversaryOn(date: Date, on: Date) {
    const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const month = date.getUTCMonth();
    const day = month === 1 && date.getUTCDate() === 29 && !leap(on.getUTCFullYear()) ? 28 : date.getUTCDate();
    return on.getUTCMonth() === month && on.getUTCDate() === day;
}

/**
 * Daily People jobs (UTC days, like the rest of module 10):
 * - 02:00 — HR setting `attendance_required`: yesterday's missing attendance becomes ABSENT / ON_LEAVE / HOLIDAY (AttendanceService.markMissedDays).
 * - 07:00 — HR settings `notify_birthdays` / `notify_anniversaries`: notices through 14 Notifications.
 */
@Injectable()
export class PeopleJobs {
    private readonly logger = new Logger(PeopleJobs.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly events: EventsService,
        private readonly attendance: AttendanceService,
    ) { }

    @Cron('0 2 * * *', { timeZone: 'UTC' })
    async missedAttendance() {
        try {
            const n = await this.attendance.markMissedDays(addDays(todayUtc(), -1));
            if (n) this.logger.log(`marked ${n} absent day(s)`);
        } catch (error) {
            this.logger.warn(`missed-attendance job failed: ${(error as Error).message}`);
        }
    }

    @Cron('0 7 * * *', { timeZone: 'UTC' })
    async celebrationsJob() {
        try {
            const n = await this.celebrations(todayUtc());
            if (n) this.logger.log(`sent ${n} birthday / anniversary notice(s)`);
        } catch (error) {
            this.logger.warn(`celebrations job failed: ${(error as Error).message}`);
        }
    }

    /**
     * Birthday and work-anniversary notices for `on` (one event per person and day, deduplicated by `dedupe_key`).
     * Birthdays are personal data (01 §60): the notice goes to the employee and their manager only and never shows the
     * age. Anniversaries (whole years since `hire_date`) also go to the colleagues of the same department. People hidden
     * from the directory only get their own notice.
     */
    async celebrations(on: Date, organizationId?: string) {
        const orgs = await this.prisma.employeeHrSettings.findMany({
            where: { OR: [{ notify_birthdays: true }, { notify_anniversaries: true }], ...(organizationId && { organization_id: organizationId }) },
            select: { organization_id: true, notify_birthdays: true, notify_anniversaries: true },
        });
        let sent = 0;
        for (const settings of orgs) {
            const employees = await this.prisma.employee.findMany({
                where: {
                    organization_id: settings.organization_id, archived_at: null, deleted_at: null, employment_status: { not: 'TERMINATED' },
                    OR: [...(settings.notify_birthdays ? [{ date_of_birth: { not: null } }] : []), ...(settings.notify_anniversaries ? [{ hire_date: { lt: on } }] : [])],
                },
                select: {
                    id: true, membership_id: true, department_team_id: true, directory_visible: true, date_of_birth: true, hire_date: true,
                    preferred_name: true, legal_first_name: true, legal_last_name: true,
                    manager: { select: { membership_id: true, employment_status: true } },
                    membership: { select: { user: { select: userSelect } } },
                },
            });
            const ctx = backgroundContext(settings.organization_id);
            for (const e of employees) {
                const name = personName(e);
                const manager = e.manager && e.manager.employment_status !== 'TERMINATED' ? [e.manager.membership_id] : [];
                const notices: { kind: 'birthday' | 'anniversary'; recipients: string[]; title: string; body: string; years?: number }[] = [];
                if (settings.notify_birthdays && e.date_of_birth && isAnniversaryOn(e.date_of_birth, on)) {
                    notices.push({ kind: 'birthday', recipients: [e.membership_id, ...(e.directory_visible ? manager : [])], title: `Today is ${name}'s birthday`, body: `Wish ${name} a happy birthday.` });
                }
                const years = e.hire_date ? on.getUTCFullYear() - e.hire_date.getUTCFullYear() : 0;
                if (settings.notify_anniversaries && e.hire_date && years > 0 && isAnniversaryOn(e.hire_date, on)) {
                    const colleagues = e.directory_visible && e.department_team_id
                        ? (await this.prisma.employee.findMany({
                            where: { organization_id: settings.organization_id, department_team_id: e.department_team_id, archived_at: null, deleted_at: null, employment_status: { not: 'TERMINATED' }, id: { not: e.id } },
                            select: { membership_id: true },
                        })).map((c) => c.membership_id)
                        : [];
                    notices.push({
                        kind: 'anniversary', years,
                        recipients: [e.membership_id, ...(e.directory_visible ? manager : []), ...colleagues],
                        title: `${name} celebrates ${years} year${years === 1 ? '' : 's'} with the company`, body: `${name} joined on ${isoDate(e.hire_date)}.`,
                    });
                }
                for (const n of notices) {
                    const dedupe = `employees.employee.${n.kind}:${e.id}:${isoDate(on)}`;
                    if (await this.prisma.platformEvent.findFirst({ where: { organization_id: settings.organization_id, dedupe_key: dedupe }, select: { id: true } })) continue;
                    this.events.publish(ctx, {
                        event_key: `employees.employee.${n.kind}`, module: ModuleKey.EMPLOYEES, entity_type: RecordEntityType.EMPLOYEE, entity_id: e.id, dedupe_key: dedupe,
                        payload: {
                            employee_id: e.id, date: isoDate(on), ...(n.years && { years: n.years }),
                            recipient_membership_ids: [...new Set(n.recipients)], notification_title: n.title, notification_body: n.body, link: `/people/employees/${e.id}`,
                        },
                    });
                    sent += 1;
                }
            }
        }
        return sent;
    }
}
