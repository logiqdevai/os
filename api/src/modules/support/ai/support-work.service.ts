import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleKey, Prisma, SupportAiSuggestionKind, TaskPriority, TicketPriority, TicketType } from 'generated/prisma';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService, PublishedEvent } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { generateOrgAiObject } from '@/integrations/ai/utils/org-ai-structured.utils';
import { supportAiModel } from '../common/support-ai-model.utils';
import { typesafeJudge, TypesafeQuestion } from '@/integrations/ai/utils/typesafe.utils';
import { systemContext } from '@/modules/finance-shared/system-context.utils';
import { defaultStatus, ensureTaskStatuses } from '@/modules/tasks/utils/task-defaults.utils';
import { nextTaskNumber, taskIdentifier } from '@/modules/tasks/utils/task-number.utils';
import { ConversationsService } from '../conversations/conversations.service';
import { TicketsService } from '../tickets/tickets.service';
import { SupportRealtimeService } from '../realtime/support-realtime.service';
import { readWorkDetection, WorkDetectionConfig } from '../common/channel-config.utils';
import { SUPPORT_PERMS } from '../common/support.constants';

/** Messages read before / after the chosen one, so the AI sees what led up to it and what was said next. */
const CONTEXT_BEFORE = 12;
const CONTEXT_AFTER = 6;
const BODY_CHARS = 2000;

const TRIGGERS = new Set(['support.conversation.created', 'support.conversation.customer_replied']);
const WORK_KINDS: SupportAiSuggestionKind[] = ['TICKET_CREATION', 'TASK_CREATION'];
const TASK_PRIORITY: Record<TicketPriority, TaskPriority> = { LOW: 'LOW', NORMAL: 'MEDIUM', HIGH: 'HIGH', URGENT: 'URGENT' };
const PRIORITY_SCALE: TicketPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

export type WorkKind = 'TICKET' | 'TASK';

const DraftSchema = z.object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(4000),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
    ticket_type: z.nativeEnum(TicketType),
});

const DetectSchema = DraftSchema.extend({
    kind: z.enum(['TICKET', 'TASK', 'NONE']),
    confidence: z.number().min(0).max(1),
    reason: z.string().trim().max(300),
});

/** Ticket or task fields from the manual dialog, or from an accepted / automatic AI proposal. */
export const CreateWorkItemSchema = z.object({
    kind: z.enum(['TICKET', 'TASK']).describe('What to create: a support `TICKET` or a `TASK`.'),
    /** The message it is created from (the AI reads it with the messages around it; kept in the audit trail). */
    message_id: z.string().uuid().describe('Message of this conversation the item is created from (ID). Kept in the audit trail.'),
    title: z.string().trim().min(1).max(300).describe('Ticket subject or task title.'),
    description: z.string().max(50000).optional().describe('Description, in Markdown.'),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional().describe('Priority. Default: `NORMAL` (`MEDIUM` for tasks).'),
    /** Ticket only. */
    ticket_type: z.nativeEnum(TicketType).optional().describe('Tickets only: the ticket type. Default: `QUESTION`.'),
    project_id: z.string().uuid().nullable().optional().describe('Project (ID). Omitted: the project of the inbox. `null`: no project.'),
    /** Task: team (task key + workflow). Ticket: handling team. */
    team_id: z.string().uuid().nullable().optional().describe('Tasks: team that gives the task key and workflow. Tickets: handling team. Omitted: the default team. `null`: no team.'),
    assignee_membership_id: z.string().uuid().nullable().optional().describe('Member to assign (membership ID).'),
});
export type CreateWorkItemInput = z.infer<typeof CreateWorkItemSchema>;

export const DraftWorkItemSchema = z.object({ kind: z.enum(['TICKET', 'TASK']).describe('What to draft: a support `TICKET` or a `TASK`.'), message_id: z.string().uuid().describe('Message of this conversation to draft from (ID). Must not be a system message.') });

type ThreadMessage = { id: string; kind: string; body: string; author_name: string | null; created_at: Date; author: { user: { display_name: string | null } | null } | null };

function speaker(m: ThreadMessage) {
    if (m.kind === 'CUSTOMER') return `Customer${m.author_name ? ` (${m.author_name})` : ''}`;
    if (m.kind === 'AI_AGENT') return 'AI assistant';
    if (m.kind === 'INTERNAL_NOTE') return `Internal note by ${m.author?.user?.display_name ?? 'a team member'}`;
    return `Support agent${m.author?.user?.display_name ? ` (${m.author.user.display_name})` : ''}`;
}

/** The thread as text, with the chosen message marked. */
function threadText(messages: ThreadMessage[], focusId: string) {
    return messages
        .map((m) => {
            const mark = m.id === focusId ? '>>> THIS MESSAGE <<< ' : '';
            return `${mark}[${speaker(m)} · ${m.created_at.toISOString().slice(0, 16).replace('T', ' ')}]\n${m.body.slice(0, BODY_CHARS)}`;
        })
        .join('\n\n');
}

/** First line of a message, cut to a title (used when no text AI can write one). */
function fallbackTitle(subject: string | null, body: string) {
    const line = body.split('\n').map((l) => l.trim()).find(Boolean) ?? '';
    const t = line.length >= 8 ? line : subject || line || 'Support request';
    return t.length > 120 ? `${t.slice(0, 117)}…` : t;
}

const SYSTEM = (kind: WorkKind, org: string, project: string | null) =>
    [
        `You turn a support conversation of ${org} into a ${kind === 'TICKET' ? 'support ticket' : 'project task for the delivery team'}.`,
        project ? `The conversation belongs to the project ${project}.` : '',
        'Focus on the message marked ">>> THIS MESSAGE <<<". Use the messages before and after it for context (what was asked, what was already answered, what was agreed).',
        `Write: a short, specific title (max 12 words, no ticket prefix, no customer name); a description in Markdown that a teammate can act on without reading the thread: what is needed or broken, relevant details (steps, URLs, versions, deadlines), and what the customer was told. Do not invent facts.`,
        'Priority: URGENT when the customer is blocked or something is down; HIGH when it affects their work; LOW when it can wait; otherwise NORMAL.',
        'Write in the language of the conversation.',
    ].filter(Boolean).join('\n');

/**
 * Tickets and tasks from support messages (13 §3, §4).
 *
 * Manual: any message (customer's or ours) → "Create ticket / task with AI": the text AI drafts title, description and priority
 * from the message and the messages around it; a person edits and creates it.
 *
 * Per channel (`SupportChannel.config.work_detection`): OFF (manual only) · SUGGEST (each customer message is checked; a
 * proposal waits in the conversation and AI review for accept / edit / reject) · AUTO (the item is created at once and noted in
 * the conversation; it stays a proposal when the support settings require approval for AI-created tasks, or when the confidence is
 * below `ai_auto_classify_threshold`). Detection runs on the organization's TypeSafe Jev key (cheap classifier) when connected, else on the text AI's
 * low-cost model; drafts come from the text AI's low-cost model (or the message itself when there is no text AI). Runs on the
 * event bus after the message is stored, never inside the request.
 */
@Injectable()
export class SupportWorkService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(SupportWorkService.name);
    private readonly listener = (e: PublishedEvent) => this.onEvent(e);
    private readonly running = new Set<string>();
    private readonly rerun = new Set<string>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly conversations: ConversationsService,
        private readonly tickets: TicketsService,
        private readonly realtime: SupportRealtimeService,
        private readonly config: ConfigService,
    ) { }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    // ---------------------------------------------------------------------------------------------
    // Manual: draft + create
    // ---------------------------------------------------------------------------------------------

    private assertCanCreate(ctx: OrgContext, kind: WorkKind) {
        const perm = kind === 'TICKET' ? SUPPORT_PERMS.ticketsCreate : 'tasks.tasks.create';
        if (!ctx.can(perm)) throw new ForbiddenException({ message: `Creating a ${kind === 'TICKET' ? 'ticket' : 'task'} needs ${perm}`, code: 'permission_denied', permissions: [perm] });
    }

    /** The message and the messages around it (oldest first). Internal notes are included only for people (`notes`). */
    private async window(conversationId: string, messageId: string, notes: boolean) {
        const kinds = notes ? ['CUSTOMER', 'AGENT', 'AI_AGENT', 'INTERNAL_NOTE'] : ['CUSTOMER', 'AGENT', 'AI_AGENT'];
        const focus = await this.prisma.supportMessage.findFirst({ where: { id: messageId, conversation_id: conversationId }, select: { id: true, kind: true, body: true, created_at: true } });
        if (!focus || focus.kind === 'SYSTEM') throw new NotFoundException({ message: 'Message not found in this conversation', code: 'message_not_found' });
        const select = { id: true, kind: true, body: true, author_name: true, created_at: true, author: { select: { user: { select: { display_name: true } } } } } as const;
        const where = { conversation_id: conversationId, kind: { in: kinds as never[] }, id: { not: focus.id } };
        const [before, after, self] = await Promise.all([
            this.prisma.supportMessage.findMany({ where: { ...where, created_at: { lte: focus.created_at } }, orderBy: { created_at: 'desc' }, take: CONTEXT_BEFORE, select }),
            this.prisma.supportMessage.findMany({ where: { ...where, created_at: { gt: focus.created_at } }, orderBy: { created_at: 'asc' }, take: CONTEXT_AFTER, select }),
            this.prisma.supportMessage.findUniqueOrThrow({ where: { id: focus.id }, select }),
        ]);
        return { focus: self, messages: [...before.reverse(), self, ...after] as ThreadMessage[] };
    }

    private async convContext(organizationId: string, conversationId: string) {
        return this.prisma.supportConversation.findFirstOrThrow({
            where: { id: conversationId, organization_id: organizationId },
            select: {
                id: true, subject: true, team_id: true, channel_id: true,
                organization: { select: { display_name: true } },
                channel: { select: { config: true } },
                inbox: { select: { project: { select: { id: true, name: true, code: true, company: { select: { name: true } } } } } },
            },
        });
    }

    /** Defaults the dialog starts from: the inbox's project and, for tasks, the channel's task team (else the conversation's team). */
    private async defaults(organizationId: string, conv: Awaited<ReturnType<SupportWorkService['convContext']>>, kind: WorkKind) {
        const work = readWorkDetection(conv.channel?.config);
        const teamId = kind === 'TASK' ? work.task_team_id ?? conv.team_id : conv.team_id;
        const team = teamId ? await this.prisma.team.findFirst({ where: { id: teamId, organization_id: organizationId }, select: { id: true, name: true, task_key: true } }) : null;
        const p = conv.inbox?.project ?? null;
        return { project: p ? { id: p.id, name: p.name, code: p.code, company: p.company } : null, team };
    }

    /** Draft a ticket or task from one message with the text AI (default model). Without AI it returns the message itself to edit. */
    async draft(ctx: OrgContext, conversationId: string, input: z.infer<typeof DraftWorkItemSchema>) {
        this.assertCanCreate(ctx, input.kind);
        await this.conversations.findBase(ctx, conversationId);
        const conv = await this.convContext(ctx.organization_id, conversationId);
        const { focus, messages } = await this.window(conversationId, input.message_id, true);
        const defaults = await this.defaults(ctx.organization_id, conv, input.kind);
        const projectName = conv.inbox?.project ? `"${conv.inbox.project.name}"${conv.inbox.project.company ? ` (client ${conv.inbox.project.company.name})` : ''}` : null;
        const res = await generateOrgAiObject(this.prisma, ctx.organization_id, {
            schema: DraftSchema,
            model: await supportAiModel(this.prisma, ctx.organization_id),
            system: SYSTEM(input.kind, conv.organization.display_name, projectName),
            prompt: `Conversation subject: ${conv.subject ?? '(none)'}\n\n${threadText(messages, focus.id)}`,
            maxTokens: 1500,
        });
        await this.audit.record(ctx, 'support_ai.work_item_drafted', { resource_type: 'support_conversation', resource_id: conversationId, outcome: res.available ? 'SUCCESS' : 'FAILURE', metadata: { kind: input.kind, message_id: focus.id, model: res.available ? res.model : null } });
        const base = { kind: input.kind, message_id: focus.id, ...defaults };
        if (!("object" in res)) {
            return { ...base, title: fallbackTitle(conv.subject, focus.body), description: focus.body, priority: 'NORMAL' as TicketPriority, ticket_type: 'QUESTION' as TicketType, ai: { available: false as const, message: res.message } };
        }
        return { ...base, ...res.object, ai: { available: true as const, model: res.model } };
    }

    /**
     * Create the ticket or task from a message. Tickets go through TicketsService (conversation link, SLA, numbering); tasks are
     * linked to the conversation (TaskLink SUPPORT_CONVERSATION). A system line in the conversation says what was created.
     */
    async createWorkItem(ctx: OrgContext, conversationId: string, dto: CreateWorkItemInput, opts: { by_ai?: boolean; suggestion_id?: string } = {}) {
        this.assertCanCreate(ctx, dto.kind);
        // Independent reads run together (each is a round trip to the database).
        const [base, conv, message] = await Promise.all([
            this.conversations.findBase(ctx, conversationId),
            this.convContext(ctx.organization_id, conversationId),
            this.prisma.supportMessage.findFirst({ where: { id: dto.message_id, conversation_id: conversationId }, select: { id: true } }),
        ]);
        if (!message) throw new NotFoundException({ message: 'Message not found in this conversation', code: 'message_not_found' });
        // Defaults only for what the caller left out (the team lookup is skipped when a team or none was chosen).
        const defaults = dto.team_id === undefined ? await this.defaults(ctx.organization_id, conv, dto.kind) : { project: conv.inbox?.project ?? null, team: null };
        const projectId = dto.project_id === undefined ? defaults.project?.id ?? null : dto.project_id;
        const teamId = dto.team_id === undefined ? defaults.team?.id ?? null : dto.team_id;
        const priority = (dto.priority ?? 'NORMAL') as TicketPriority;
        const who = opts.by_ai ? 'AI' : null;

        if (dto.kind === 'TICKET') {
            const ticket = await this.tickets.create(ctx, {
                subject: dto.title,
                description: dto.description,
                priority,
                type: dto.ticket_type ?? 'QUESTION',
                conversation_id: conversationId,
                ...(projectId && { project_id: projectId }),
                ...(teamId && { team_id: teamId }),
                ...(dto.assignee_membership_id && { assignee_membership_id: dto.assignee_membership_id }),
                ...(opts.by_ai && { source: 'AI_AGENT' as const }),
            } as never);
            // Ticket.source_message_id is for Messages-module chat messages (12 §64); a support message is kept in the audit row.
            await Promise.all([
                this.note(ctx, conversationId, `${who ? 'AI created' : 'Created'} ticket ${ticket.reference} from a message`),
                this.audit.record(ctx, 'support_conversation.ticket_created_from_message', { resource_type: 'ticket', resource_id: ticket.id, metadata: { reference: ticket.reference, conversation_id: conversationId, message_id: message.id, by_ai: !!opts.by_ai, suggestion_id: opts.suggestion_id ?? null } }),
            ]);
            return { kind: 'TICKET' as const, id: ticket.id, reference: ticket.reference, title: ticket.subject };
        }

        const [project, team, member] = await Promise.all([
            projectId ? this.prisma.project.findFirst({ where: { id: projectId, organization_id: ctx.organization_id }, select: { id: true } }) : true,
            teamId ? this.prisma.team.findFirst({ where: { id: teamId, organization_id: ctx.organization_id }, select: { id: true } }) : true,
            dto.assignee_membership_id ? this.prisma.membership.findFirst({ where: { id: dto.assignee_membership_id, organization_id: ctx.organization_id }, select: { id: true } }) : true,
        ]);
        if (!project) throw new NotFoundException({ message: 'Project not found', code: 'project_not_found' });
        if (!team) throw new NotFoundException({ message: 'Team not found', code: 'team_not_found' });
        if (!member) throw new BadRequestException({ message: 'Member not found', code: 'membership_not_found' });
        const appUrl = (this.config.get<string>('APP_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
        const link = `${appUrl}/support/c/${conversationId}`;
        const task = await this.prisma.$transaction(async (tx) => {
            const statuses = await ensureTaskStatuses(tx, ctx.organization_id, teamId);
            const number = await nextTaskNumber(tx, ctx.organization_id, teamId);
            const created = await tx.task.create({
                data: {
                    organization_id: ctx.organization_id,
                    number,
                    team_id: teamId,
                    project_id: projectId,
                    status_id: defaultStatus(statuses)?.id ?? null,
                    title: dto.title,
                    description: `${(dto.description ?? '').trim()}\n\n— From [a support conversation](${link})${base.customer_name || base.customer_email ? ` with ${base.customer_name ?? base.customer_email}` : ''}`.trim(),
                    priority: TASK_PRIORITY[priority],
                    reporter_membership_id: ctx.membership_id,
                    ...(dto.assignee_membership_id && { assignees: { create: { membership_id: dto.assignee_membership_id } } }),
                    created_by_user_id: ctx.user_id,
                },
                include: { team: { select: { task_key: true } } },
            });
            await tx.taskLink.create({ data: { task_id: created.id, entity_type: 'SUPPORT_CONVERSATION', entity_id: conversationId, relation: 'created_from', created_by_user_id: ctx.user_id } });
            return created;
        });
        const identifier = taskIdentifier(task);
        await Promise.all([
            this.note(ctx, conversationId, `${who ? 'AI created' : 'Created'} task ${identifier} from a message`),
            this.audit.record(ctx, 'support_conversation.task_created', { resource_type: 'support_conversation', resource_id: conversationId, metadata: { task_id: task.id, identifier, message_id: message.id, by_ai: !!opts.by_ai, suggestion_id: opts.suggestion_id ?? null } }),
        ]);
        this.events.publish(ctx, { event_key: 'tasks.task.created', module: ModuleKey.TASKS, entity_type: 'TASK', entity_id: task.id, payload: { identifier, title: task.title, source: 'support_conversation', conversation_id: conversationId }, activity: { summary: `Task ${identifier} created from a support conversation`, entity_label: identifier, project_id: projectId } });
        return { kind: 'TASK' as const, id: task.id, reference: identifier, title: task.title };
    }

    /** Tasks created from this conversation (for the details panel). */
    async conversationTasks(ctx: OrgContext, conversationId: string) {
        await this.conversations.findBase(ctx, conversationId);
        const links = await this.prisma.taskLink.findMany({
            where: { entity_type: 'SUPPORT_CONVERSATION', entity_id: conversationId, task: { organization_id: ctx.organization_id } },
            orderBy: { created_at: 'asc' },
            select: { task: { select: { id: true, number: true, title: true, priority: true, completed_at: true, cancelled_at: true, team: { select: { task_key: true } }, status: { select: { name: true, category: true } } } } },
        });
        return links.map(({ task }) => ({ id: task.id, identifier: taskIdentifier(task), title: task.title, priority: task.priority, status: task.status, done: !!task.completed_at || !!task.cancelled_at }));
    }

    private async note(ctx: OrgContext, conversationId: string, body: string) {
        await this.prisma.supportMessage.create({ data: { conversation_id: conversationId, organization_id: ctx.organization_id, kind: 'SYSTEM', body, author_membership_id: ctx.membership_id } });
        this.realtime.toWatchers(conversationId, 'conversation.updated', { conversation_id: conversationId, event_key: 'support.ai.work_item' });
    }

    // ---------------------------------------------------------------------------------------------
    // Detection on incoming customer messages (SUGGEST / AUTO)
    // ---------------------------------------------------------------------------------------------

    private onEvent(e: PublishedEvent) {
        if (!TRIGGERS.has(e.event_key) || e.entity_type !== 'SUPPORT_CONVERSATION' || !e.entity_id) return;
        const id = e.entity_id;
        setImmediate(() => this.handle(e.organization_id, id));
    }

    /** One run per conversation at a time; a message that arrives meanwhile triggers exactly one more run. */
    private async handle(organizationId: string, conversationId: string) {
        if (this.running.has(conversationId)) {
            this.rerun.add(conversationId);
            return;
        }
        this.running.add(conversationId);
        try {
            await this.detect(organizationId, conversationId);
        } catch (error) {
            this.logger.warn(`Work detection failed for ${conversationId}: ${(error as Error).message}`);
        } finally {
            this.running.delete(conversationId);
            if (this.rerun.delete(conversationId)) setImmediate(() => this.handle(organizationId, conversationId));
        }
    }

    private async detect(organizationId: string, conversationId: string) {
        const conv = await this.prisma.supportConversation.findFirst({
            where: { id: conversationId, organization_id: organizationId, merged_into_conversation_id: null },
            select: { id: true, subject: true, channel: { select: { config: true, is_active: true } }, organization: { select: { display_name: true } }, inbox: { select: { project: { select: { name: true, company: { select: { name: true } } } } } } },
        });
        if (!conv?.channel?.is_active) return;
        const cfg = readWorkDetection(conv.channel.config);
        if (cfg.mode === 'OFF') return;

        const last = await this.prisma.supportMessage.findFirst({ where: { conversation_id: conversationId, kind: 'CUSTOMER' }, orderBy: { created_at: 'desc' }, select: { id: true, body: true } });
        if (!last || last.body.trim().length < 3) return;
        // Once per message; and never a second proposal while one is waiting in this conversation.
        const seen = await this.prisma.supportAiSuggestion.findFirst({ where: { conversation_id: conversationId, kind: { in: WORK_KINDS }, OR: [{ source_message_id: last.id }, { status: 'PENDING' }] }, select: { id: true } });
        if (seen) return;
        // A conversation that already has a ticket gets no second ticket from the AI (tasks are still possible).
        const hasTicket = await this.prisma.ticket.count({ where: { organization_id: organizationId, archived_at: null, OR: [{ conversation_id: conversationId }, { conversations: { some: { conversation_id: conversationId } } }] } });
        const kinds = cfg.kinds.filter((k) => !(k === 'TICKET' && hasTicket));
        if (!kinds.length) return;

        const { messages } = await this.window(conversationId, last.id, false);
        const thread = threadText(messages, last.id);
        const project = conv.inbox?.project ? `"${conv.inbox.project.name}"${conv.inbox.project.company ? ` (client ${conv.inbox.project.company.name})` : ''}` : null;
        const found = await this.classify(organizationId, thread, kinds, conv.organization.display_name, project);
        if (!found || found.kind === 'NONE' || found.confidence < cfg.min_confidence || !kinds.includes(found.kind)) return;

        const draft = found.draft ?? (await this.cheapDraft(organizationId, found.kind, thread, conv.subject, conv.organization.display_name, project)) ?? {
            title: fallbackTitle(conv.subject, last.body), description: last.body, priority: found.priority, ticket_type: 'QUESTION' as TicketType, model: null,
        };
        await this.propose(organizationId, conversationId, last.id, cfg, found, { ...draft, priority: found.priority ?? draft.priority });
    }

    /**
     * Is the message a ticket, a task or neither? TypeSafe Jev when connected (choice + priority score in one cheap call); else the
     * text AI's low-cost model, which also drafts title and description in the same call.
     */
    private async classify(organizationId: string, thread: string, kinds: WorkKind[], org: string, project: string | null): Promise<{ kind: WorkKind | 'NONE'; confidence: number; priority: TicketPriority; detector: 'TYPESAFE' | 'TEXT_AI'; model: string; reason: string | null; draft: { title: string; description: string; priority: TicketPriority; ticket_type: TicketType; model: string } | null } | null> {
        const options: Record<string, string> = {};
        if (kinds.includes('TICKET')) options.ticket = 'A problem, bug, outage, error or account / billing issue the support team must track until it is solved.';
        if (kinds.includes('TASK')) options.task = 'A request for concrete work by the delivery team: a change, new feature, content to add or update, or something to build or configure.';
        options.none = 'Nothing to track: thanks, small talk, a confirmation, or a question a direct reply fully answers.';
        const questions: Record<string, TypesafeQuestion> = {
            work: { type: 'choice', instructions: 'What should the support team do with the message marked ">>> THIS MESSAGE <<<" (read the earlier messages for context)?', criteria: options },
            priority: { type: 'score', instructions: 'How urgent the request in the marked message is', criteria: ['Low: can wait', 'Normal', 'High: affects their work', 'Urgent: they are blocked or something is down'] },
        };
        const ts = await typesafeJudge(this.prisma, organizationId, { state: thread, questions });
        if ("answers" in ts) {
            const work = ts.answers.work;
            const prio = ts.answers.priority;
            if (work?.type !== 'choice') return null;
            const priority = prio?.type === 'score' ? PRIORITY_SCALE[Math.min(3, Math.max(0, Math.round(prio.score)))] : 'NORMAL';
            const kind = work.choice === 'ticket' ? 'TICKET' : work.choice === 'task' ? 'TASK' : 'NONE';
            return { kind, confidence: work.confidence, priority, detector: 'TYPESAFE', model: ts.model, reason: null, draft: null };
        }
        if (ts.reason !== 'not_configured') this.logger.warn(`TypeSafe unavailable, using the text AI: ${ts.message}`);
        const res = await generateOrgAiObject(this.prisma, organizationId, {
            schema: DetectSchema,
            cheap: true,
            system: [
                SYSTEM(kinds.length === 1 ? kinds[0] : 'TICKET', org, project),
                `First decide what the marked customer message needs: ${kinds.includes('TICKET') ? `TICKET (${options.ticket}) ` : ''}${kinds.includes('TASK') ? `TASK (${options.task}) ` : ''}NONE (${options.none}).`,
                'confidence: 0–1, how sure you are of that decision. reason: one short sentence why. When kind is NONE, title, description and priority may be minimal.',
            ].join('\n'),
            prompt: thread,
            maxTokens: 1500,
        });
        if (!("object" in res)) {
            if (res.reason !== 'ai_not_configured') this.logger.warn(`Work detection skipped: ${res.message}`);
            return null;
        }
        const o = res.object;
        return { kind: o.kind, confidence: o.confidence, priority: o.priority, detector: 'TEXT_AI', model: res.model, reason: o.reason || null, draft: { title: o.title, description: o.description, priority: o.priority, ticket_type: o.ticket_type, model: res.model } };
    }

    /** Title and description after a TypeSafe detection, on the text AI's low-cost model (null without a text AI). */
    private async cheapDraft(organizationId: string, kind: WorkKind, thread: string, subject: string | null, org: string, project: string | null) {
        const res = await generateOrgAiObject(this.prisma, organizationId, { schema: DraftSchema, cheap: true, system: SYSTEM(kind, org, project), prompt: `Conversation subject: ${subject ?? '(none)'}\n\n${thread}`, maxTokens: 1500 });
        return "object" in res ? { ...res.object, model: res.model } : null;
    }

    private async propose(
        organizationId: string,
        conversationId: string,
        messageId: string,
        cfg: WorkDetectionConfig,
        found: { kind: WorkKind | 'NONE'; confidence: number; detector: 'TYPESAFE' | 'TEXT_AI'; model: string; reason: string | null },
        draft: { title: string; description: string; priority: TicketPriority; ticket_type: TicketType; model: string | null },
    ) {
        const kind = found.kind as WorkKind;
        const payload = { work_kind: kind, title: draft.title, description: draft.description, priority: draft.priority, ticket_type: draft.ticket_type, detector: found.detector, detector_model: found.model, draft_model: draft.model, team_id: kind === 'TASK' ? cfg.task_team_id : null };
        const ctx = systemContext(organizationId);
        const suggestionKind: SupportAiSuggestionKind = kind === 'TICKET' ? 'TICKET_CREATION' : 'TASK_CREATION';

        // Org-wide AI rules (support settings, 13 §3): an AUTO channel still only proposes when AI-created tasks need approval, or
        // when the detection confidence is below the organization's automatic-classification threshold.
        const settings = await this.prisma.supportSettings.findUnique({ where: { organization_id: organizationId }, select: { ai_require_task_approval: true, ai_auto_classify_threshold: true } });
        const threshold = settings?.ai_auto_classify_threshold == null ? null : Number(settings.ai_auto_classify_threshold);
        const needsApproval = kind === 'TASK' && (settings?.ai_require_task_approval ?? true);
        const auto = cfg.mode === 'AUTO' && !needsApproval && (threshold === null || found.confidence >= threshold);

        if (!auto) {
            const s = await this.prisma.supportAiSuggestion.create({
                data: { organization_id: organizationId, kind: suggestionKind, conversation_id: conversationId, source_message_id: messageId, model: found.model, payload: payload as Prisma.InputJsonValue, explanation: found.reason, confidence: found.confidence },
            });
            await this.audit.record(ctx, 'support_ai.work_item_proposed', { resource_type: 'support_ai_suggestion', resource_id: s.id, metadata: { kind, conversation_id: conversationId, message_id: messageId, confidence: found.confidence, detector: found.detector } });
            this.events.publish(ctx, { event_key: 'support.ai.suggestion_created', module: ModuleKey.SUPPORT, entity_kind: 'support_ai_suggestion', entity_id: s.id, payload: { kind: suggestionKind, conversation_id: conversationId } });
            this.realtime.toWatchers(conversationId, 'conversation.updated', { conversation_id: conversationId, event_key: 'support.ai.work_item' });
            return;
        }

        // AUTO: create it now, then keep the decision as an auto-applied suggestion (AI review history, accuracy feedback).
        const created = await this.createWorkItem(ctx, conversationId, { kind, message_id: messageId, title: draft.title, description: draft.description, priority: draft.priority, ticket_type: draft.ticket_type, ...(kind === 'TASK' && { team_id: cfg.task_team_id }) }, { by_ai: true });
        await this.prisma.supportAiSuggestion.create({
            data: {
                organization_id: organizationId, kind: suggestionKind, conversation_id: conversationId, source_message_id: messageId, model: found.model,
                payload: { ...payload, created: created } as Prisma.InputJsonValue, explanation: found.reason, confidence: found.confidence,
                status: 'AUTO_APPLIED', auto_applied: true, applied_at: new Date(), ...(created.kind === 'TICKET' && { ticket_id: created.id }),
            },
        });
        await this.audit.record(ctx, 'support_ai.work_item_auto_created', { resource_type: 'support_conversation', resource_id: conversationId, metadata: { kind, id: created.id, reference: created.reference, confidence: found.confidence, detector: found.detector } });
    }
}
