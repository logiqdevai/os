import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, Prisma, RecordEntityType, TimesheetStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { TrashRegistry, TrashRow } from '@/shared/trash/trash.registry';
import { TIME_READ_ALL, TimeAccessService } from './common/time-access.service';
import { TimeLedgerService } from './common/time-ledger.service';
import { isoDate } from './common/time-dates';

const DELETE_OWN = 'time.entries.delete_own';
const UPDATE_TEAM = 'time.entries.update_team';
/** Timesheet statuses that still accept changed entries (same as the ledger's open sheets). */
const OPEN_SHEET: TimesheetStatus[] = [TimesheetStatus.OPEN, TimesheetStatus.REJECTED];

const hours = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return [h ? `${h}h` : '', m || !h ? `${m}m` : ''].filter(Boolean).join(' ');
};
const memberName = (u?: { display_name?: string | null; first_name?: string | null; last_name?: string | null; email?: string | null } | null) =>
    u ? u.display_name || [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email || null : null;

/**
 * Time entries in the Time trash (shared/trash). Time entries had a soft delete before the shared trash; their
 * queries keep filtering `deleted_at: null` themselves (TimeEntry is not in the automatic trash filter).
 *
 * Deleting (draft / rejected entries only, like before) moves the entry to the trash and recomputes its timesheet
 * (TimeEntriesService.remove). Restoring puts it back on its timesheet and recomputes the totals again, which is why
 * the restore is custom. The daily clean-up (or "Delete forever") deletes the row (adjustments cascade).
 */
@Injectable()
export class TimeTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly access: TimeAccessService,
        private readonly ledger: TimeLedgerService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'time_entry', module: ModuleKey.TIME_TRACKING, entity_type: RecordEntityType.TIME_ENTRY, event_prefix: 'time.entry', label: 'Time entry', plural: 'Time entries',
            permissions: [DELETE_OWN, UPDATE_TEAM],
            delegate: (db) => db.timeEntry,
            select: {
                date: true, duration_minutes: true, description: true, membership_id: true, timesheet_id: true, status: true, is_locked: true, invoice_id: true,
                project: { select: { name: true } },
                membership: { select: { user: { select: { display_name: true, first_name: true, last_name: true, email: true } } } },
            },
            display: (r) => ({
                title: `${hours(r.duration_minutes ?? 0)} on ${isoDate(r.date)}`,
                subtitle: [memberName(r.membership?.user), r.project?.name, r.description].filter(Boolean).join(' · ') || null,
            }),
            search: ['description'],
            scope: (ctx) => this.scope(ctx),
            // The timer link is cleared like the old soft delete did (a timer may own one entry only).
            trash_data: { timer_id: null },
            assertRestorable: (ctx, row) => this.assertRestorable(ctx, row),
            custom: { restore: (ctx, id) => this.restore(ctx, id) },
            purge: async (_ctx, row, db) => { await db.timeEntry.delete({ where: { id: row.id } }); },
        });
    }

    /**
     * Trashed entries the caller could have deleted: their own with time.entries.delete_own, other members' they act on
     * with time.entries.update_team (TimeAccessService.canActOnMember: organization scope with read_all, else their teams
     * and the projects they own).
     */
    private async scope(ctx: OrgContext): Promise<Prisma.TimeEntryWhereInput | null> {
        const me = ctx.membership_id;
        const or: Prisma.TimeEntryWhereInput[] = [];
        if (me && ctx.can(DELETE_OWN)) or.push({ membership_id: me });
        if (ctx.can(UPDATE_TEAM)) {
            const scope = ctx.scopeOf(UPDATE_TEAM);
            if (scope?.organization && (ctx.can(TIME_READ_ALL) || !me)) {
                or.push(me ? { OR: [{ membership_id: null }, { membership_id: { not: me } }] } : { organization_id: ctx.organization_id });
            } else if (me) {
                const others = (await this.access.teamMemberIds(ctx.organization_id, me)).filter((id) => id !== me);
                if (others.length) or.push({ membership_id: { in: others } });
            }
        }
        return or.length ? { OR: or } : null;
    }

    /** An entry comes back onto its timesheet only while that timesheet still accepts changes. */
    private async assertRestorable(_ctx: OrgContext, row: TrashRow) {
        if (!row.timesheet_id) return;
        const sheet = await this.prisma.timesheet.findUnique({ where: { id: row.timesheet_id }, select: { status: true } });
        if (sheet && !OPEN_SHEET.includes(sheet.status)) {
            throw new ConflictException({ message: `The timesheet of this entry is ${sheet.status.toLowerCase()}. Reopen it before restoring the entry.`, code: 'timesheet_not_open' });
        }
    }

    /** Restore: clear the trash columns, put the entry on a timesheet (its own, or the open one for its week) and recompute totals. */
    private async restore(ctx: OrgContext, id: string) {
        const entry = await this.prisma.timeEntry.findFirstOrThrow({ where: { id, organization_id: ctx.organization_id, deleted_at: { not: null } } });
        await this.prisma.$transaction(async (tx) => {
            let timesheetId = entry.timesheet_id;
            if (!timesheetId && entry.membership_id) timesheetId = (await this.ledger.openTimesheet(tx, ctx, entry.membership_id, entry.date)).id;
            await tx.timeEntry.update({ where: { id }, data: { deleted_at: null, deleted_by_membership_id: null, timesheet_id: timesheetId } });
            await this.ledger.recompute(tx, timesheetId);
            await this.audit.record(ctx, 'time_entry.restored_from_trash', {
                resource_type: 'time_entry', resource_id: id, branch_id: entry.branch_id,
                metadata: { title: `${hours(entry.duration_minutes)} on ${isoDate(entry.date)}`, date: isoDate(entry.date), duration_minutes: entry.duration_minutes, project_id: entry.project_id },
            }, tx);
        });
        this.events.publish(ctx, {
            event_key: 'time.entry.restored_from_trash', module: ModuleKey.TIME_TRACKING, entity_type: RecordEntityType.TIME_ENTRY, entity_id: id,
            payload: { owner_membership_id: entry.membership_id, title: `${hours(entry.duration_minutes)} on ${isoDate(entry.date)}` },
            activity: { summary: `restored time entry ${hours(entry.duration_minutes)} on ${isoDate(entry.date)} from the trash`, entity_label: `${hours(entry.duration_minutes)} on ${isoDate(entry.date)}` },
        });
        return { id, restored: true };
    }
}
