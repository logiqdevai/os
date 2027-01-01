import { Injectable } from '@nestjs/common';
import { ModuleKey, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { systemContext } from '@/shared/authorization/utils/system-context.utils';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { slugify } from '@/modules/auth/services/organization-setup.service';
import { SupportSetupService } from '../common/support-setup.service';

export interface PortalRoute {
    inbox_id: string;
    channel_id: string;
}

const PORTAL_INBOX_NAME = 'Client portal';

/**
 * Where messages and requests from the client portal land (13 §1): the organization's Client portal channel and its inbox.
 *
 * The first portal message of an organization creates a "Client portal" inbox with a PORTAL channel when none exists, so
 * portal conversations get a real channel (AI agent, work detection and CSAT settings apply) and their own inbox. Rules:
 * - A PORTAL channel in an inbox that is not archived is reused, also when an admin switched the channel off (it then
 *   still routes, but its AI and work detection stay off) or moved it to another inbox.
 * - Channels in archived inboxes do not count: archiving retires the inbox, so a fresh one is created.
 * - When the channel was removed but the Client portal inbox is still active, a new channel is connected to that inbox.
 * - Creation runs under a per-organization Postgres advisory lock and re-checks inside it, so parallel first messages
 *   (several API instances included) create exactly one inbox and channel.
 */
@Injectable()
export class PortalInboxService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly setup: SupportSetupService,
    ) { }

    async route(organizationId: string): Promise<PortalRoute> {
        const existing = await this.find(this.prisma, organizationId);
        if (existing) return existing;
        await this.setup.ensureDefaults(organizationId);

        const ctx = systemContext(organizationId);
        const created = await this.prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`support.portal_inbox:${organizationId}`}))`;
            const again = await this.find(tx, organizationId);
            if (again) return { route: again, created: null };

            // The Client portal inbox is still there (its channel was removed): connect a new channel to it.
            const slug = slugify(PORTAL_INBOX_NAME);
            const kept = await tx.supportInbox.findFirst({ where: { organization_id: organizationId, slug, archived_at: null } });
            if (kept) {
                const channel = await this.createChannel(tx, ctx, kept.id);
                return { route: { inbox_id: kept.id, channel_id: channel.id }, created: { inbox: null, channel } };
            }

            // Start from the default inbox's routing so portal messages reach the same people as before.
            const settings = await tx.supportSettings.findUnique({ where: { organization_id: organizationId }, select: { default_inbox_id: true } });
            const base = settings?.default_inbox_id
                ? await tx.supportInbox.findFirst({
                    where: { id: settings.default_inbox_id, organization_id: organizationId },
                    select: { team_id: true, branch_id: true, default_assignee_membership_id: true, default_sla_policy_id: true, routing_strategy: true, signature: true },
                })
                : null;
            const inbox = await tx.supportInbox.create({
                data: {
                    organization_id: organizationId,
                    name: PORTAL_INBOX_NAME,
                    slug: await this.uniqueSlug(tx, organizationId),
                    description: 'Messages and requests from the client portal. Created automatically with the first portal message.',
                    team_id: base?.team_id ?? null,
                    branch_id: base?.branch_id ?? null,
                    default_assignee_membership_id: base?.default_assignee_membership_id ?? null,
                    default_sla_policy_id: base?.default_sla_policy_id ?? null,
                    routing_strategy: base?.routing_strategy ?? 'MANUAL',
                    signature: base?.signature ?? null,
                },
            });
            await this.audit.record(ctx, 'support_inbox.created', { resource_type: 'support_inbox', resource_id: inbox.id, branch_id: inbox.branch_id, metadata: { after: { name: inbox.name }, automatic: true, reason: 'first_portal_message' } }, tx);
            const channel = await this.createChannel(tx, ctx, inbox.id);
            return { route: { inbox_id: inbox.id, channel_id: channel.id }, created: { inbox, channel } };
        });

        if (created.created) {
            const { inbox, channel } = created.created;
            if (inbox) this.events.publish(ctx, { event_key: 'support.inbox.created', module: ModuleKey.SUPPORT, entity_kind: 'support_inbox', entity_id: inbox.id, payload: { name: inbox.name, automatic: true } });
            this.events.publish(ctx, { event_key: 'support.channel.created', module: ModuleKey.SUPPORT, entity_kind: 'support_channel', entity_id: channel.id, payload: { type: channel.type, name: channel.name, automatic: true } });
        }
        return created.route;
    }

    private async createChannel(tx: Prisma.TransactionClient, ctx: OrgContext, inboxId: string) {
        const channel = await tx.supportChannel.create({
            data: { organization_id: ctx.organization_id, inbox_id: inboxId, type: 'PORTAL', name: PORTAL_INBOX_NAME, is_active: true, csat_enabled: true, verified_at: new Date() },
        });
        await this.audit.record(ctx, 'support_channel.created', { resource_type: 'support_channel', resource_id: channel.id, metadata: { type: channel.type, inbox_id: inboxId, automatic: true, reason: 'first_portal_message' } }, tx);
        return channel;
    }

    private async find(db: Prisma.TransactionClient, organizationId: string): Promise<PortalRoute | null> {
        const ch = await db.supportChannel.findFirst({
            where: { organization_id: organizationId, type: 'PORTAL', inbox: { archived_at: null } },
            orderBy: [{ is_active: 'desc' }, { created_at: 'asc' }],
            select: { id: true, inbox_id: true },
        });
        return ch ? { inbox_id: ch.inbox_id, channel_id: ch.id } : null;
    }

    private async uniqueSlug(db: Prisma.TransactionClient, organizationId: string) {
        const base = slugify(PORTAL_INBOX_NAME);
        let slug = base;
        for (let i = 2; await db.supportInbox.findFirst({ where: { organization_id: organizationId, slug }, select: { id: true } }); i++) slug = `${base}-${i}`;
        return slug;
    }
}
