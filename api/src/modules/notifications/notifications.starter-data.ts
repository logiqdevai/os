import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, NotificationCategory, NotificationChannel } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { NotificationsService } from './notifications.service';

/**
 * Starter email templates (/notifications/admin/templates) for the events people most often get by email.
 * No html_body: the branded email layout wraps title, body and button at send time. Variables come from the
 * delivery context ({{actor.name}}, {{recipient.name}}, {{entity_label}}, {{organization.name}}, {{title}}, {{body}}, {{url}}).
 */
const STARTER_TEMPLATES: { key: string; module: ModuleKey; category: NotificationCategory; subject: string; title: string; body: string; cta: string }[] = [
    { key: 'tasks.task.assigned', module: ModuleKey.TASKS, category: NotificationCategory.ASSIGNMENT, subject: '{{actor.name}} assigned you {{entity_label}}', title: 'You have a new task', body: 'Hi {{recipient.name}}, {{actor.name}} assigned you "{{entity_label}}".', cta: 'Open task' },
    { key: 'tasks.task.commented', module: ModuleKey.TASKS, category: NotificationCategory.REPLY, subject: 'New comment on {{entity_label}}', title: '{{actor.name}} commented', body: '{{body}}', cta: 'Reply' },
    { key: 'calendar.event_created', module: ModuleKey.CALENDAR, category: NotificationCategory.INVITATION, subject: 'Invitation: {{entity_label}}', title: 'You are invited', body: '{{actor.name}} invited you to "{{entity_label}}". {{body}}', cta: 'View event' },
    { key: 'calendar.booking_created', module: ModuleKey.CALENDAR, category: NotificationCategory.GENERAL, subject: 'New booking: {{entity_label}}', title: 'Someone booked time with you', body: '{{body}}', cta: 'View booking' },
    { key: 'employees.leave.requested', module: ModuleKey.EMPLOYEES, category: NotificationCategory.APPROVAL, subject: '{{actor.name}} requested time off', title: 'Leave request to review', body: '{{actor.name}} requested {{entity_label}}. {{body}}', cta: 'Review request' },
    { key: 'employees.leave.approved', module: ModuleKey.EMPLOYEES, category: NotificationCategory.STATUS_CHANGE, subject: 'Your time off was approved', title: 'Leave approved', body: 'Good news, {{recipient.name}}: {{entity_label}} was approved by {{actor.name}}.', cta: 'View request' },
    { key: 'proposals.proposal.accepted', module: ModuleKey.PROPOSALS, category: NotificationCategory.STATUS_CHANGE, subject: 'Proposal accepted: {{entity_label}}', title: 'Your proposal was accepted', body: '"{{entity_label}}" was accepted. {{body}}', cta: 'Open proposal' },
    { key: 'contracts.contract.signed', module: ModuleKey.CONTRACTS, category: NotificationCategory.STATUS_CHANGE, subject: 'Contract signed: {{entity_label}}', title: 'Contract fully signed', body: 'All parties signed "{{entity_label}}".', cta: 'Open contract' },
    { key: 'support.ticket.created', module: ModuleKey.SUPPORT, category: NotificationCategory.GENERAL, subject: 'New ticket: {{entity_label}}', title: 'New support ticket', body: '{{body}}', cta: 'Open ticket' },
    { key: 'support.ticket.sla_breached', module: ModuleKey.SUPPORT, category: NotificationCategory.SLA, subject: 'SLA breached: {{entity_label}}', title: 'A ticket missed its SLA', body: '"{{entity_label}}" is past its SLA target. {{body}}', cta: 'Open ticket' },
    { key: 'time.timesheet.approved', module: ModuleKey.TIME_TRACKING, category: NotificationCategory.STATUS_CHANGE, subject: 'Your timesheet was approved', title: 'Timesheet approved', body: '{{actor.name}} approved {{entity_label}}.', cta: 'View timesheet' },
    { key: 'crm.deal.won', module: ModuleKey.CRM, category: NotificationCategory.STATUS_CHANGE, subject: 'Deal won: {{entity_label}}', title: 'A deal was won', body: '{{actor.name}} marked "{{entity_label}}" as won. {{body}}', cta: 'Open deal' },
    { key: 'organizations.integration.spend_threshold_reached', module: ModuleKey.ADMINISTRATION, category: NotificationCategory.BILLING, subject: '{{title}}', title: '{{title}}', body: '{{body}}', cta: 'Open integration' },
    { key: 'announcement.published', module: ModuleKey.NOTIFICATIONS, category: NotificationCategory.ANNOUNCEMENT, subject: '{{title}}', title: '{{title}}', body: '{{body}}', cta: 'Read announcement' },
];

/** Module 14 starter data: the organization's own notification email templates. */
@Injectable()
export class NotificationsStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly prisma: PrismaService,
        private readonly notifications: NotificationsService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'notifications.templates',
                module: ModuleKey.NOTIFICATIONS,
                description: 'Notification email templates',
                seed: async ({ organization_id }) => {
                    const data = [];
                    for (const t of STARTER_TEMPLATES) {
                        const type = await this.notifications.resolveEventType(organization_id, t.key, t.module, t.category);
                        data.push({ organization_id, event_type_id: type.id, channel: NotificationChannel.EMAIL, locale: null, subject: t.subject, title: t.title, body: t.body, cta_label: t.cta });
                    }
                    // locale is NULL, which the unique index does not dedupe: skip templates the organization already has.
                    const existing = new Set((await this.prisma.notificationTemplate.findMany({ where: { organization_id, channel: NotificationChannel.EMAIL, locale: null }, select: { event_type_id: true } })).map((r) => r.event_type_id));
                    const rows = data.filter((r) => !existing.has(r.event_type_id));
                    if (rows.length) await this.prisma.notificationTemplate.createMany({ data: rows });
                },
            },
        ]);
    }
}
