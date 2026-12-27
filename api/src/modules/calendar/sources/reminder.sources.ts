import { Injectable } from '@nestjs/common';
import { CrmActivityStatus, CrmActivityType, MessageReminderStatus, ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { activityScopeWhere } from '@/modules/crm/common/crm-scope.utils';
import { CalendarItem, CalendarSourceDefinition, DEFAULT_REMINDER_MINUTES, ITEM_CAP, SourceBusy, SyncItem, timedItem } from './calendar-source.types';

const OPEN_REMINDER: MessageReminderStatus[] = [MessageReminderStatus.PENDING, MessageReminderStatus.SNOOZED, MessageReminderStatus.TRIGGERED];
const minutes = (n: number) => n * 60_000;
const excerpt = (text: string | null | undefined, max = 80) => {
    const t = (text ?? '').replace(/\s+/g, ' ').trim();
    return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/** CRM activity types per source key (02 §13). MEETING activities are calendar events already. */
const CRM_TYPES: Record<'crm_follow_ups' | 'crm_calls', CrmActivityType[]> = {
    crm_follow_ups: [CrmActivityType.FOLLOW_UP, CrmActivityType.REMINDER],
    crm_calls: [CrmActivityType.CALL],
};

/**
 * 19 §5–7 — the reminders group: standalone reminders (calendar events of the system type `reminder`), message reminders
 * (12 §21) and CRM calls / follow-ups (02 §13) of the member. Always on the member's calendar, they count as busy for
 * free/busy and booking links, and they sync to the member's default Google / Microsoft calendar.
 */
@Injectable()
export class ReminderSources {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
    ) { }

    definitions(): CalendarSourceDefinition[] {
        return [
            {
                key: 'reminders',
                label: 'Reminders',
                description: 'Reminders you add on the calendar (events of the type Reminder).',
                group: 'reminders',
                always_on: true,
                available: () => true,
                // Standalone reminders are calendar events: listed, synced and counted as busy with the events.
                list: async () => [],
            },
            {
                key: 'message_reminders',
                label: 'Message reminders',
                description: '“Remind me” on a message in Messages.',
                group: 'reminders',
                always_on: true,
                available: (ctx) => !!ctx.membership_id && ctx.can('messaging.messages.read'),
                list: (ctx, from, to) => this.messageReminders(ctx, from, to),
                busy: (org, ids, from, to) => this.messageBusy(org, ids, from, to),
                sync: {
                    mapping_source: 'message_reminder',
                    push_keys: ['message_reminders'],
                    items: (org, member, keys, from, to) => keys.includes('message_reminders') ? this.messageSyncItems(org, member, { remind_at: { gte: from, lt: to } }) : Promise.resolve([]),
                    stillSynced: async (org, member, keys, ids) => {
                        if (!keys.includes('message_reminders') || !ids.length) return new Set();
                        const rows = await this.prisma.messageReminder.findMany({ where: { id: { in: ids }, organization_id: org, membership_id: member, status: { in: OPEN_REMINDER } }, select: { id: true } });
                        return new Set(rows.map((r) => r.id));
                    },
                    deleted: async (org, ids) => {
                        const rows = await this.prisma.messageReminder.findMany({ where: { id: { in: ids }, organization_id: org }, select: { id: true, status: true } });
                        const live = new Map(rows.map((r) => [r.id, r.status]));
                        return new Set(ids.filter((id) => !live.has(id) || live.get(id) === MessageReminderStatus.CANCELLED));
                    },
                    applyRemote: (ctx, id, remote) => this.moveMessageReminder(ctx, id, remote.starts_at),
                },
            },
            this.crmSource('crm_follow_ups', 'Follow-ups', 'CRM follow-ups and reminders you own.'),
            this.crmSource('crm_calls', 'Calls', 'CRM calls you own.'),
        ];
    }

    // ------------------------------------------------------------------ message reminders

    private async messageReminders(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        if (!ctx.membership_id) return [];
        const rows = await this.prisma.messageReminder.findMany({
            where: { organization_id: ctx.organization_id, membership_id: ctx.membership_id, status: { in: [...OPEN_REMINDER, MessageReminderStatus.COMPLETED] }, remind_at: { gte: new Date(from.getTime() - minutes(DEFAULT_REMINDER_MINUTES)), lt: to } },
            select: { id: true, remind_at: true, note: true, status: true, message: { select: { id: true, channel_id: true, parent_message_id: true, body_plain: true, body: true, channel: { select: { name: true } } } } },
            orderBy: { remind_at: 'asc' },
            take: ITEM_CAP,
        });
        return rows.map((r) => timedItem('message_reminders', r.id, {
            title: r.note?.trim() || `Reminder: ${excerpt(r.message.body_plain ?? r.message.body, 60) || 'message'}`,
            starts_at: r.remind_at,
            ends_at: new Date(r.remind_at.getTime() + minutes(DEFAULT_REMINDER_MINUTES)),
            color: 'warning',
            link: `/messages/c/${r.message.channel_id}?thread=${r.message.parent_message_id ?? r.message.id}`,
            done: r.status === MessageReminderStatus.COMPLETED,
            detail: r.message.channel?.name ? `#${r.message.channel.name}` : 'Message',
        }));
    }

    private async messageBusy(org: string, ids: string[], from: Date, to: Date): Promise<SourceBusy[]> {
        const rows = await this.prisma.messageReminder.findMany({
            where: { organization_id: org, membership_id: { in: ids }, status: { in: OPEN_REMINDER }, remind_at: { gte: new Date(from.getTime() - minutes(DEFAULT_REMINDER_MINUTES)), lt: to } },
            select: { id: true, membership_id: true, remind_at: true, note: true },
        });
        return rows.map((r) => ({ membership_id: r.membership_id, start: r.remind_at, end: new Date(r.remind_at.getTime() + minutes(DEFAULT_REMINDER_MINUTES)), title: r.note?.trim() || 'Reminder', source: 'message_reminders', source_id: r.id }));
    }

    private async messageSyncItems(org: string, member: string, where: Prisma.MessageReminderWhereInput): Promise<SyncItem[]> {
        const rows = await this.prisma.messageReminder.findMany({
            where: { organization_id: org, membership_id: member, status: { in: OPEN_REMINDER }, ...where },
            select: { id: true, remind_at: true, note: true, updated_at: true, message: { select: { channel_id: true, parent_message_id: true, id: true, body_plain: true, body: true } } },
            take: ITEM_CAP,
        });
        const app = process.env.APP_URL ?? '';
        return rows.map((r) => ({
            id: r.id,
            updated_at: r.updated_at,
            input: {
                title: r.note?.trim() || `Reminder: ${excerpt(r.message.body_plain ?? r.message.body, 60) || 'message'}`,
                description: [excerpt(r.message.body_plain ?? r.message.body, 500), `${app}/messages/c/${r.message.channel_id}?thread=${r.message.parent_message_id ?? r.message.id}`].filter(Boolean).join('\n\n'),
                location: null,
                starts_at: r.remind_at,
                ends_at: new Date(r.remind_at.getTime() + minutes(DEFAULT_REMINDER_MINUTES)),
                all_day: false,
                timezone: 'UTC',
                recurrence_rule: null,
                recurrence_exdates: [],
                reminders: [{ method: 'popup', minutes: 0 }],
                meeting_url: null,
                create_conference: false,
                private: true,
                shows_as_busy: true,
            },
        }));
    }

    /** Moved in Google / Microsoft: the reminder fires at the new time (status back to pending). */
    private async moveMessageReminder(ctx: OrgContext, id: string, at: Date) {
        const r = await this.prisma.messageReminder.findFirst({ where: { id, organization_id: ctx.organization_id, membership_id: ctx.membership_id ?? '__none__' } });
        if (!r || r.remind_at.getTime() === at.getTime()) return false;
        await this.prisma.messageReminder.update({ where: { id }, data: { remind_at: at, status: MessageReminderStatus.PENDING, triggered_at: null } });
        await this.audit.record(ctx, 'messaging.reminder.updated', { resource_type: 'message_reminder', resource_id: id, metadata: { before: { remind_at: r.remind_at }, after: { remind_at: at }, via: 'calendar_sync' } });
        return true;
    }

    // ------------------------------------------------------------------ CRM calls and follow-ups

    private crmSource(key: 'crm_follow_ups' | 'crm_calls', label: string, description: string): CalendarSourceDefinition {
        const types = CRM_TYPES[key];
        return {
            key,
            label,
            description,
            group: 'reminders',
            always_on: true,
            available: (ctx) => !!ctx.membership_id && ctx.can('crm.activities.read'),
            list: async (ctx, from, to) => {
                if (!ctx.membership_id) return [];
                const rows = await this.prisma.crmActivity.findMany({
                    where: {
                        organization_id: ctx.organization_id, type: { in: types }, owner_membership_id: ctx.membership_id, calendar_event_id: null,
                        status: { in: [CrmActivityStatus.PLANNED, CrmActivityStatus.COMPLETED] }, starts_at: { lt: to, gte: new Date(from.getTime() - 86_400_000) },
                        ...activityScopeWhere(ctx, 'crm.activities.read'),
                    },
                    select: { id: true, title: true, type: true, status: true, starts_at: true, ends_at: true, duration_minutes: true, company: { select: { name: true } }, lead: { select: { name: true } } },
                    orderBy: { starts_at: 'asc' },
                    take: ITEM_CAP,
                });
                return rows.filter((a) => this.end(a) > from).map((a) => timedItem(key, a.id, {
                    title: a.title,
                    starts_at: a.starts_at as Date,
                    ends_at: this.end(a),
                    color: key === 'crm_calls' ? 'info' : 'warning',
                    link: '/crm/activities',
                    done: a.status === CrmActivityStatus.COMPLETED,
                    detail: a.company?.name ?? a.lead?.name ?? (key === 'crm_calls' ? 'Call' : 'Follow-up'),
                }));
            },
            busy: async (org, ids, from, to) => {
                const rows = await this.prisma.crmActivity.findMany({
                    where: { organization_id: org, type: { in: types }, owner_membership_id: { in: ids }, calendar_event_id: null, status: CrmActivityStatus.PLANNED, starts_at: { lt: to, gte: new Date(from.getTime() - 86_400_000) } },
                    select: { id: true, title: true, owner_membership_id: true, starts_at: true, ends_at: true, duration_minutes: true },
                });
                return rows.filter((a) => this.end(a) > from).map((a) => ({ membership_id: a.owner_membership_id as string, start: a.starts_at as Date, end: this.end(a), title: a.title, source: key, source_id: a.id }));
            },
            sync: {
                mapping_source: 'crm_activity',
                push_keys: [key],
                items: async (org, member, keys, from, to) => {
                    if (!keys.includes(key)) return [];
                    const rows = await this.prisma.crmActivity.findMany({
                        where: { organization_id: org, type: { in: types }, owner_membership_id: member, calendar_event_id: null, status: CrmActivityStatus.PLANNED, starts_at: { gte: from, lt: to } },
                        select: { id: true, title: true, description: true, type: true, location: true, meeting_url: true, starts_at: true, ends_at: true, duration_minutes: true, updated_at: true, company: { select: { name: true } } },
                        take: ITEM_CAP,
                    });
                    const app = process.env.APP_URL ?? '';
                    return rows.map((a) => ({
                        id: a.id,
                        updated_at: a.updated_at,
                        input: {
                            title: a.title,
                            description: [a.description, a.company?.name ? `Customer: ${a.company.name}` : null, `${app}/crm/activities`].filter(Boolean).join('\n\n'),
                            location: a.location,
                            starts_at: a.starts_at as Date,
                            ends_at: this.end(a),
                            all_day: false,
                            timezone: 'UTC',
                            recurrence_rule: null,
                            recurrence_exdates: [],
                            reminders: [{ method: 'popup', minutes: 10 }],
                            meeting_url: a.meeting_url,
                            create_conference: false,
                            private: true,
                            shows_as_busy: true,
                        },
                    }));
                },
                stillSynced: async (org, member, keys, ids) => {
                    if (!keys.includes(key) || !ids.length) return new Set();
                    const rows = await this.prisma.crmActivity.findMany({ where: { id: { in: ids }, organization_id: org, owner_membership_id: member, type: { in: types }, status: CrmActivityStatus.PLANNED, calendar_event_id: null }, select: { id: true } });
                    return new Set(rows.map((r) => r.id));
                },
                deleted: async (org, ids) => {
                    const rows = await this.prisma.crmActivity.findMany({ where: { id: { in: ids }, organization_id: org }, select: { id: true, status: true } });
                    const live = new Map(rows.map((r) => [r.id, r.status]));
                    return new Set(ids.filter((id) => !live.has(id) || live.get(id) === CrmActivityStatus.CANCELLED));
                },
                applyRemote: (ctx, id, remote) => this.moveActivity(ctx, id, remote.starts_at, remote.ends_at, remote.title),
            },
        };
    }

    private end(a: { starts_at: Date | null; ends_at: Date | null; duration_minutes: number | null }) {
        const start = a.starts_at as Date;
        if (a.ends_at && a.ends_at > start) return a.ends_at;
        return new Date(start.getTime() + minutes(a.duration_minutes ?? DEFAULT_REMINDER_MINUTES));
    }

    /** Moved / renamed in Google / Microsoft: same write as an edit in CRM (scope-checked, audited, published). */
    private async moveActivity(ctx: OrgContext, id: string, starts: Date, ends: Date, title: string) {
        const a = await this.prisma.crmActivity.findFirst({ where: { id, organization_id: ctx.organization_id, ...activityScopeWhere(ctx, 'crm.activities.update') } });
        if (!a || !ctx.can('crm.activities.update')) return false;
        const data: Prisma.CrmActivityUpdateInput = {};
        if (a.starts_at?.getTime() !== starts.getTime()) data.starts_at = starts;
        if (ends > starts && a.ends_at?.getTime() !== ends.getTime()) {
            data.ends_at = ends;
            data.duration_minutes = Math.round((ends.getTime() - starts.getTime()) / 60_000);
        }
        if (title && title !== a.title) data.title = title.slice(0, 300);
        if (!Object.keys(data).length) return false;
        await this.prisma.crmActivity.update({ where: { id }, data });
        await this.audit.record(ctx, 'crm.activity.updated', { resource_type: 'crm_activity', resource_id: id, metadata: { before: { starts_at: a.starts_at, ends_at: a.ends_at, title: a.title }, after: data, via: 'calendar_sync' } });
        this.events.publish(ctx, {
            event_key: 'crm.activity.updated', module: ModuleKey.CRM, entity_type: RecordEntityType.CRM_ACTIVITY, entity_id: id,
            payload: { title: (data.title as string) ?? a.title, type: a.type, status: a.status, company_id: a.company_id, deal_id: a.deal_id, owner_membership_id: a.owner_membership_id, via: 'calendar_sync' },
            changes: data as Record<string, unknown>,
        });
        return true;
    }
}
