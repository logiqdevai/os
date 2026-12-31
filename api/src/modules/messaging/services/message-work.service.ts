import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MessageKind, RecordEntityType, TaskPriority, TicketPriority, TicketType } from 'generated/prisma';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { generateOrgAiObject } from '@/integrations/ai/utils/org-ai-structured.utils';
import { TasksService } from '@/modules/tasks/services/tasks.service';
import { TicketsService } from '@/modules/support/tickets/tickets.service';
import { ticketScopeWhere } from '@/modules/support/common/support-scope.utils';
import { taskIdentifier } from '@/modules/tasks/utils/task-number.utils';
import { MessagesService } from './messages.service';
import { UNSENT_STATUSES } from '../utils/message-status.utils';

/** Messages read before / after the chosen one (same thread, or the channel's top level), so the AI sees the context. */
const CONTEXT_BEFORE = 12;
const CONTEXT_AFTER = 6;
const BODY_CHARS = 2000;

const TASK_PRIORITY: Record<TicketPriority, TaskPriority> = { LOW: 'LOW', NORMAL: 'MEDIUM', HIGH: 'HIGH', URGENT: 'URGENT' };
const TASK_CREATE = 'tasks.tasks.create';
const TICKET_CREATE = 'support.tickets.create';

export const MessageWorkKindSchema = z.enum(['TICKET', 'TASK']).describe('`TASK` for a task, `TICKET` for a support ticket.');
export type MessageWorkKind = z.infer<typeof MessageWorkKindSchema>;

const DraftSchema = z.object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(4000),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
    ticket_type: z.nativeEnum(TicketType),
});

export const DraftMessageWorkItemSchema = z.object({
    id: z.string().uuid().describe('Message id'),
    kind: MessageWorkKindSchema,
});
export type DraftMessageWorkItemInput = z.infer<typeof DraftMessageWorkItemSchema>;

/** Ticket or task fields from the dialog (or an MCP client). */
export const CreateMessageWorkItemSchema = z.object({
    id: z.string().uuid().describe('Message id'),
    kind: MessageWorkKindSchema,
    title: z.string().trim().min(1).max(300).describe('Title of the task or subject of the ticket (up to 300 characters).'),
    description: z.string().max(50000).optional().describe('Description in Markdown. A link back to the message is appended.'),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional().describe('Priority. Default `NORMAL` (a task gets `MEDIUM`).'),
    /** Ticket only. */
    ticket_type: z.nativeEnum(TicketType).optional().describe('Tickets only: the ticket type. Default `QUESTION`.'),
    /** Omitted = the conversation's project; null = no project. */
    project_id: z.string().uuid().nullable().optional().describe('Project of the item. Omit for the conversation\'s project; `null` for none.'),
    /** Task: team (task key + workflow). Ticket: handling team. Omitted = the conversation's team; null = none. */
    team_id: z.string().uuid().nullable().optional().describe('Task: the team (task key and workflow). Ticket: the handling team. Omit for the conversation\'s team; `null` for none.'),
    assignee_membership_id: z.string().uuid().nullable().optional().describe('Membership ID of the person to assign.'),
});
export type CreateMessageWorkItemInput = z.infer<typeof CreateMessageWorkItemSchema>;

/** REST bodies (the message id is in the path). */
export const DraftMessageWorkItemBodySchema = DraftMessageWorkItemSchema.omit({ id: true });
export type DraftMessageWorkItemBody = z.infer<typeof DraftMessageWorkItemBodySchema>;
export const CreateMessageWorkItemBodySchema = CreateMessageWorkItemSchema.omit({ id: true });
export type CreateMessageWorkItemBody = z.infer<typeof CreateMessageWorkItemBodySchema>;

type ContextMessage = { id: string; body_plain: string | null; body: string; created_at: Date; author: { user: { display_name: string | null; first_name: string | null; last_name: string | null } | null } | null; author_user: { display_name: string | null } | null };

const who = (m: ContextMessage) => {
    const u = m.author?.user;
    return (u?.display_name || [u?.first_name, u?.last_name].filter(Boolean).join(' ') || m.author_user?.display_name || 'Someone').trim();
};

/** The conversation as text, with the chosen message marked. */
function threadText(messages: ContextMessage[], focusId: string) {
    return messages
        .map((m) => `${m.id === focusId ? '>>> THIS MESSAGE <<< ' : ''}[${who(m)} · ${m.created_at.toISOString().slice(0, 16).replace('T', ' ')}]\n${(m.body_plain ?? m.body).slice(0, BODY_CHARS)}`)
        .join('\n\n');
}

/** First line of the message cut to a title (when no text AI can write one). */
export function fallbackTitle(body: string) {
    const line = body.split('\n').map((l) => l.trim()).find(Boolean) ?? '';
    const t = line || 'Follow up on a message';
    return t.length > 120 ? `${t.slice(0, 117)}…` : t;
}

const SYSTEM = (kind: MessageWorkKind, org: string, where: string, project: string | null) =>
    [
        `You turn a team chat conversation (${where}) of ${org} into a ${kind === 'TICKET' ? 'support ticket' : 'task for the team'}.`,
        project ? `The conversation belongs to the project ${project}.` : '',
        'Focus on the message marked ">>> THIS MESSAGE <<<". Use the messages before and after it for context (what was asked, what was already answered, what was agreed).',
        'Write: a short, specific title (max 12 words, no prefix, no person names); a description in Markdown that a teammate can act on without reading the chat: what is needed or broken, relevant details (steps, URLs, versions, deadlines) and decisions already made. Do not invent facts.',
        'Priority: URGENT when someone is blocked or something is down; HIGH when it affects work now; LOW when it can wait; otherwise NORMAL.',
        'Write in the language of the conversation.',
    ].filter(Boolean).join('\n');

/**
 * Tasks and tickets from a Messages chat message (12 §64, §60): "Create task / ticket with AI" in a message's menu. The text AI
 * drafts title, description and priority from the message and the messages around it (the same thread, or the channel's top
 * level); a person edits and creates it. The task is linked to the message (TaskLink MESSAGE); the ticket keeps it in
 * `source_message_id` with source CHANNEL_MESSAGE. Defaults: the conversation's project and team.
 *
 * End-to-end encrypted messages (12 §56) are never read on the server: there is no AI draft for them (the browser fills the dialog
 * from the text it decrypted) and the task or ticket holds only what the person typed in the dialog.
 */
@Injectable()
export class MessageWorkService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly messages: MessagesService,
        private readonly tasks: TasksService,
        private readonly tickets: TicketsService,
        private readonly config: ConfigService,
    ) { }

    private assertCanCreate(ctx: OrgContext, kind: MessageWorkKind) {
        const perm = kind === 'TICKET' ? TICKET_CREATE : TASK_CREATE;
        if (!ctx.can(perm)) throw new ForbiddenException({ message: `Creating a ${kind === 'TICKET' ? 'ticket' : 'task'} needs ${perm}`, code: 'permission_denied', permissions: [perm] });
    }

    /** The message (readable by the caller, sent, not deleted or a system line) and its conversation. */
    private async source(ctx: OrgContext, messageId: string) {
        const m = await this.messages.messageForRead(ctx, messageId);
        if (m.deleted_at || m.kind === MessageKind.SYSTEM || UNSENT_STATUSES.includes(m.status)) {
            throw new BadRequestException({ message: 'Tasks and tickets can only be created from a sent message', code: 'message_not_usable' });
        }
        const channel = await this.prisma.channel.findUniqueOrThrow({
            where: { id: m.channel_id },
            select: {
                id: true, kind: true, name: true, display_name: true, team_id: true, project_id: true, is_encrypted: true,
                project: { select: { id: true, name: true, code: true, team_id: true, company: { select: { name: true } } } },
                organization: { select: { display_name: true } },
            },
        });
        return { message: m, channel };
    }

    /** Defaults the dialog starts from: the conversation's project and team (a project channel's team, else the project's). */
    private async defaults(ctx: OrgContext, channel: Awaited<ReturnType<MessageWorkService['source']>>['channel']) {
        const teamId = channel.team_id ?? channel.project?.team_id ?? null;
        const team = teamId ? await this.prisma.team.findFirst({ where: { id: teamId, organization_id: ctx.organization_id }, select: { id: true, name: true, task_key: true } }) : null;
        const p = channel.project;
        return { project: p ? { id: p.id, name: p.name, code: p.code } : null, team };
    }

    private async context(channelId: string, focus: { id: string; created_at: Date; parent_message_id: string | null }) {
        const select = {
            id: true, body: true, body_plain: true, created_at: true,
            author: { select: { user: { select: { display_name: true, first_name: true, last_name: true } } } },
            author_user: { select: { display_name: true } },
        } as const;
        // A reply reads its thread (with the root); a top-level message reads the channel's top level.
        const scope = focus.parent_message_id ? { OR: [{ parent_message_id: focus.parent_message_id }, { id: focus.parent_message_id }] } : { parent_message_id: null };
        const where = { channel_id: channelId, deleted_at: null, is_encrypted: false, kind: { not: MessageKind.SYSTEM }, status: { notIn: UNSENT_STATUSES }, id: { not: focus.id }, ...scope };
        const [before, after, self] = await Promise.all([
            this.prisma.message.findMany({ where: { ...where, created_at: { lte: focus.created_at } }, orderBy: { created_at: 'desc' }, take: CONTEXT_BEFORE, select }),
            this.prisma.message.findMany({ where: { ...where, created_at: { gt: focus.created_at } }, orderBy: { created_at: 'asc' }, take: CONTEXT_AFTER, select }),
            this.prisma.message.findUniqueOrThrow({ where: { id: focus.id }, select }),
        ]);
        return [...before.reverse(), self, ...after] as ContextMessage[];
    }

    /**
     * Draft a task or ticket from a message with the organization's text AI. Without AI (or for an encrypted message) it returns
     * the defaults and `ai.available: false`; the caller fills title and description itself.
     */
    async draft(ctx: OrgContext, input: DraftMessageWorkItemInput) {
        this.assertCanCreate(ctx, input.kind);
        const { message, channel } = await this.source(ctx, input.id);
        const defaults = await this.defaults(ctx, channel);
        const base = { kind: input.kind, message_id: message.id, channel_id: channel.id, ...defaults };
        if (message.is_encrypted) {
            return { ...base, title: '', description: '', priority: 'NORMAL' as TicketPriority, ticket_type: 'QUESTION' as TicketType, ai: { available: false as const, reason: 'encrypted', message: 'End-to-end encrypted messages are never sent to the AI' } };
        }
        const messages = await this.context(channel.id, message);
        const where = channel.kind === 'DIRECT' || channel.kind === 'GROUP_DIRECT' ? 'a direct message' : `the channel #${channel.display_name ?? channel.name ?? 'channel'}`;
        const project = channel.project ? `"${channel.project.name}"${channel.project.company ? ` (client ${channel.project.company.name})` : ''}` : null;
        const res = await generateOrgAiObject(this.prisma, ctx.organization_id, {
            schema: DraftSchema,
            system: SYSTEM(input.kind, channel.organization.display_name, where, project),
            prompt: threadText(messages, message.id),
            maxTokens: 1500,
        });
        await this.audit.record(ctx, 'message.work_item_drafted', { resource_type: 'message', resource_id: message.id, outcome: res.available ? 'SUCCESS' : 'FAILURE', metadata: { kind: input.kind, channel_id: channel.id, model: res.available ? res.model : null } });
        const text = message.body_plain ?? message.body;
        if (!('object' in res)) {
            return { ...base, title: fallbackTitle(text), description: text, priority: 'NORMAL' as TicketPriority, ticket_type: 'QUESTION' as TicketType, ai: { available: false as const, reason: res.reason, message: res.message } };
        }
        return { ...base, ...res.object, ai: { available: true as const, model: res.model } };
    }

    /** Create the task or ticket from a message (TasksService / TicketsService: numbering, workflow, SLA, audit, events). */
    async create(ctx: OrgContext, dto: CreateMessageWorkItemInput) {
        this.assertCanCreate(ctx, dto.kind);
        const { message, channel } = await this.source(ctx, dto.id);
        // Defaults only for what the caller left out.
        const defaults = dto.project_id === undefined || dto.team_id === undefined ? await this.defaults(ctx, channel) : null;
        const projectId = dto.project_id === undefined ? defaults?.project?.id ?? null : dto.project_id;
        const teamId = dto.team_id === undefined ? defaults?.team?.id ?? null : dto.team_id;
        const priority = (dto.priority ?? 'NORMAL') as TicketPriority;
        const appUrl = (this.config.get<string>('APP_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
        const link = message.parent_message_id ? `${appUrl}/messages/c/${channel.id}?thread=${message.parent_message_id}` : `${appUrl}/messages/c/${channel.id}`;
        const description = `${(dto.description ?? '').trim()}\n\n— From [a message in Messages](${link})`.trim();

        if (dto.kind === 'TICKET') {
            const ticket = await this.tickets.create(
                ctx,
                {
                    subject: dto.title,
                    description,
                    priority,
                    type: dto.ticket_type ?? 'QUESTION',
                    source: 'CHANNEL_MESSAGE',
                    ...(projectId && { project_id: projectId }),
                    ...(teamId && { team_id: teamId }),
                    ...(dto.assignee_membership_id && { assignee_membership_id: dto.assignee_membership_id }),
                },
                undefined,
                { source_message_id: message.id },
            );
            await this.audit.record(ctx, 'message.ticket_created', { resource_type: 'message', resource_id: message.id, metadata: { ticket_id: ticket.id, reference: ticket.reference, channel_id: channel.id } });
            return { kind: 'TICKET' as const, id: ticket.id, reference: ticket.reference, title: ticket.subject };
        }

        const task = await this.tasks.create(
            ctx,
            {
                title: dto.title,
                description,
                priority: TASK_PRIORITY[priority],
                ...(teamId && { team_id: teamId }),
                project_id: projectId,
                ...(dto.assignee_membership_id && { assignee_ids: [dto.assignee_membership_id] }),
            },
            { links: [{ entity_type: RecordEntityType.MESSAGE, entity_id: message.id, relation: 'created_from' }] },
        );
        const identifier = taskIdentifier(task);
        await this.audit.record(ctx, 'message.task_created', { resource_type: 'message', resource_id: message.id, metadata: { task_id: task.id, identifier, channel_id: channel.id } });
        return { kind: 'TASK' as const, id: task.id, reference: identifier, title: task.title };
    }

    /** Tasks and tickets already created from this message (shown in the dialog so nobody creates a duplicate). */
    async createdFrom(ctx: OrgContext, messageId: string) {
        const { message } = await this.source(ctx, messageId);
        const [links, tickets] = await Promise.all([
            ctx.can('tasks.tasks.read')
                ? this.prisma.taskLink.findMany({
                    where: { entity_type: RecordEntityType.MESSAGE, entity_id: message.id, task: { organization_id: ctx.organization_id, deleted_at: null, ...this.tasks.scopeWhere(ctx) } },
                    select: { task: { select: { id: true, number: true, title: true, team: { select: { task_key: true } } } } },
                })
                : [],
            ctx.can('support.tickets.read')
                ? this.prisma.ticket.findMany({ where: { organization_id: ctx.organization_id, source_message_id: message.id, deleted_at: null, ...ticketScopeWhere(ctx, 'support.tickets.read') }, select: { id: true, reference: true, subject: true } })
                : [],
        ]);
        return {
            data: [
                ...links.map(({ task }) => ({ kind: 'TASK' as const, id: task.id, reference: taskIdentifier(task), title: task.title })),
                ...tickets.map((t) => ({ kind: 'TICKET' as const, id: t.id, reference: t.reference, title: t.subject })),
            ],
        };
    }
}
