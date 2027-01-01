import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { ConversationsService } from './conversations/conversations.service';
import { ConversationQuerySchema, CreateConversationSchema, LogCallConversationSchema, LogCallSchema, PostMessageSchema, UpdateConversationSchema } from './conversations/dto/conversation.dto';
import { TicketsService } from './tickets/tickets.service';
import { CreateTicketSchema, TicketQuerySchema, UpdateTicketSchema } from './tickets/dto/ticket.dto';
import { KnowledgeService } from './knowledge/knowledge.service';
import { ArticleQuerySchema, CreateArticleSchema } from './knowledge/dto/knowledge.dto';
import { SupportAnalyticsService } from './analytics/analytics.service';
import { SupportAiService } from './ai/support-ai.service';
import { IncidentsService } from './incidents/incidents.service';
import { IncidentQuerySchema } from './incidents/dto/incident.dto';
import { SupportEmailService } from './email/support-email.service';
import { SupportAiAgentService } from './ai/support-ai-agent.service';
import { InboxesService } from './inboxes/inboxes.service';
import { ChannelAiConfigSchema, OfficeHoursSchema, PageRulesSchema, WorkDetectionSchema } from './common/channel-config.utils';
import { SupportWorkService } from './ai/support-work.service';
import { WorkTaskFieldsSchema, WorkTicketFieldsSchema } from './ai/dto/work-item.dto';
import { AcceptSuggestionSchema, RejectSuggestionSchema, SuggestionQuerySchema } from './ai/dto/support-ai.dto';
import { CreateWorkItemSchema, DraftWorkItemSchema } from './ai/dto/support-work.dto';
import { AnalyticsQuerySchema } from './analytics/dto/analytics-query.schema';
import { idInput } from '@/core/mcp/mcp.schemas';

const M = ModuleKey.SUPPORT;

/** MCP adapter for 13 Support — same service methods and validation as REST (roles-and-permissions rule §5). */
@Injectable()
export class SupportMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly conversations: ConversationsService,
        private readonly tickets: TicketsService,
        private readonly knowledge: KnowledgeService,
        private readonly analytics: SupportAnalyticsService,
        private readonly ai: SupportAiService,
        private readonly incidents: IncidentsService,
        private readonly email: SupportEmailService,
        private readonly aiAgent: SupportAiAgentService,
        private readonly inboxes: InboxesService,
        private readonly work: SupportWorkService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            // --- Conversations -----------------------------------------------------------------
            { name: 'support_conversations_read', description: 'List inbox conversations (views: all, mine, unassigned, mentions; filter by status, inbox, channel, customer).', permission: 'support.conversations.read', module: M, resource_type: 'support_conversation', input: ConversationQuerySchema, handler: (ctx, a) => this.conversations.findAll(ctx, a) },
            { name: 'support_conversations_get', description: 'Get one conversation with its messages (replies and internal notes), linked tickets, people copied on email replies (cc_emails) and the same customer\'s other open conversations (other_open_conversations).', permission: 'support.conversations.read', module: M, resource_type: 'support_conversation', input: idInput, handler: (ctx, a) => this.conversations.findOne(ctx, a.id) },
            {
                name: 'support_conversations_create',
                description: 'Start a conversation: from your own system through an API channel (channel_id; first_message_kind CUSTOMER for a customer request), or an outbound message (first_message_kind AGENT). channel_id sets the channel type and inbox.',
                permission: 'support.conversations.create',
                module: M,
                resource_type: 'support_conversation',
                input: CreateConversationSchema,
                handler: (ctx, a) => this.conversations.create(ctx, a),
            },
            {
                name: 'support_calls_log_new',
                description: 'Log a phone call that starts a new conversation on a PHONE channel (direction INBOUND or OUTBOUND, duration, notes, caller). The notes are never sent to the customer.',
                permission: 'support.conversations.create',
                module: M,
                resource_type: 'support_conversation',
                input: LogCallConversationSchema,
                handler: (ctx, a) => this.conversations.logCallConversation(ctx, a),
            },
            {
                name: 'support_calls_log',
                description: 'Log another phone call (a call back, a follow-up) on an existing conversation. The notes are never sent to the customer.',
                permission: 'support.conversations.reply',
                module: M,
                resource_type: 'support_conversation',
                input: LogCallSchema,
                handler: (ctx, { idInput: cid, ...dto }) => this.conversations.logCall(ctx, cid, dto),
            },
            {
                name: 'support_conversations_reply',
                description: 'Send a public reply to the customer (kind AGENT) or add a private internal note (kind INTERNAL_NOTE).',
                permission: 'support.conversations.reply',
                module: M,
                resource_type: 'support_conversation',
                sensitive: true,
                input: PostMessageSchema,
                handler: (ctx, { idInput: cid, ...dto }) => this.conversations.postMessage(ctx, cid, dto),
            },
            {
                name: 'support_conversations_assign',
                description: 'Assign a conversation to a member (null to unassign).',
                permission: 'support.conversations.assign',
                module: M,
                resource_type: 'support_conversation',
                input: z.object({ id: z.string().uuid(), assignee_membership_id: z.string().uuid().nullable(), team_id: z.string().uuid().nullable().optional() }),
                handler: (ctx, { idInput: cid, ...dto }) => this.conversations.assign(ctx, cid, dto),
            },
            { name: 'support_conversations_close', description: 'Resolve a conversation.', permission: 'support.conversations.close', module: M, resource_type: 'support_conversation', input: idInput, handler: (ctx, a) => this.conversations.close(ctx, a.id) },
            {
                name: 'support_conversations_update',
                description: 'Update a conversation: subject, priority, team, customer (company/contact), transfer to another inbox (inbox_id), or the people copied on email replies (cc_emails, replaces the list).',
                permission: 'support.conversations.update',
                module: M,
                resource_type: 'support_conversation',
                input: UpdateConversationSchema,
                handler: (ctx, { idInput: cid, ...dto }) => this.conversations.update(ctx, cid, dto),
            },
            {
                name: 'support_conversations_merge',
                description: 'Merge a conversation into another one (e.g. the same customer wrote twice): its messages and tickets move to into_conversation_id and it is resolved. Get candidates from other_open_conversations in support_conversations_get.',
                permission: 'support.conversations.update',
                module: M,
                resource_type: 'support_conversation',
                input: z.object({ id: z.string().uuid(), into_conversation_id: z.string().uuid() }),
                handler: (ctx, { idInput: cid, into_conversation_id }) => this.conversations.merge(ctx, cid, { into_conversation_id }),
            },
            // --- Tickets -----------------------------------------------------------------------
            { name: 'support_tickets_read', description: 'List tickets (state=open|closed, priority, assignee=me|unassigned|<id>, sla=breached|at_risk, company_id, requester_contact_id, project_id, search).', permission: 'support.tickets.read', module: M, resource_type: 'ticket', input: TicketQuerySchema, handler: (ctx, a) => this.tickets.findAll(ctx, a) },
            { name: 'support_tickets_get', description: 'Get one ticket by id or reference (e.g. SUP-1042) with SLA timers, tasks, history and time spent (time_spent).', permission: 'support.tickets.read', module: M, resource_type: 'ticket', input: z.object({ id_or_reference: z.string().min(1) }), handler: (ctx, a) => this.tickets.findOne(ctx, a.id_or_reference) },
            { name: 'support_tickets_create', description: 'Create a support ticket (SLA starts immediately).', permission: 'support.tickets.create', module: M, resource_type: 'ticket', input: CreateTicketSchema, handler: (ctx, a) => this.tickets.create(ctx, a) },
            { name: 'support_tickets_delete', description: 'Move a ticket to the Support trash (restorable with support_trash_restore until the trash period ends; then it is deleted with its history, SLA timers and links). Conversations stay.', permission: 'support.tickets.delete', module: M, resource_type: 'ticket', sensitive: true, input: idInput, handler: (ctx, a) => this.tickets.remove(ctx, a.id) },
            { name: 'support_tickets_update', description: 'Update ticket fields (subject, type, priority, category, team, customer, project; null clears customer/project).', permission: 'support.tickets.update', module: M, resource_type: 'ticket', input: UpdateTicketSchema, handler: (ctx, { idInput: tid, ...dto }) => this.tickets.update(ctx, tid, dto) },
            {
                name: 'support_tickets_change_status',
                description: 'Move a ticket to another status (see GET /support/ticket-statuses).',
                permission: 'support.tickets.update',
                module: M,
                resource_type: 'ticket',
                input: z.object({ id: z.string().uuid(), status_id: z.string().uuid(), reason: z.string().max(1000).optional(), resolution: z.string().max(10000).optional() }),
                handler: (ctx, { idInput: tid, ...dto }) => this.tickets.changeStatus(ctx, tid, dto),
            },
            {
                name: 'support_tickets_assign',
                description: 'Assign a ticket to a member and/or team.',
                permission: 'support.tickets.assign',
                module: M,
                resource_type: 'ticket',
                input: z.object({ id: z.string().uuid(), assignee_membership_id: z.string().uuid().nullable(), team_id: z.string().uuid().nullable().optional() }),
                handler: (ctx, { idInput: tid, ...dto }) => this.tickets.assign(ctx, tid, dto),
            },
            {
                name: 'support_tickets_reply',
                description: 'Reply to the ticket requester (AGENT) or add an internal note.',
                permission: 'support.conversations.reply',
                module: M,
                resource_type: 'ticket',
                sensitive: true,
                input: z.object({ id: z.string().uuid(), kind: z.enum(['AGENT', 'INTERNAL_NOTE']), body: z.string().min(1).max(50000) }),
                handler: (ctx, { idInput: tid, ...dto }) => this.tickets.reply(ctx, tid, dto),
            },
            {
                name: 'support_tickets_convert_to_task',
                description: 'Convert a ticket into a Task with a permanent link (idempotent).',
                permission: 'support.tickets.convert_to_task',
                module: M,
                resource_type: 'ticket',
                sensitive: true,
                input: z.object({ id: z.string().uuid(), title: z.string().max(300).optional(), project_id: z.string().uuid().optional(), team_id: z.string().uuid().optional(), assignee_membership_id: z.string().uuid().optional() }),
                handler: (ctx, { idInput: tid, ...dto }) => this.tickets.convertToTask(ctx, tid, dto),
            },
            {
                name: 'support_tickets_merge',
                description: 'Merge a duplicate ticket into another one.',
                permission: 'support.tickets.merge',
                module: M,
                resource_type: 'ticket',
                sensitive: true,
                input: z.object({ id: z.string().uuid(), into_ticket_id: z.string().uuid() }),
                handler: (ctx, { idInput: tid, ...dto }) => this.tickets.merge(ctx, tid, dto),
            },
            {
                name: 'support_tickets_escalate',
                description: 'Escalate a ticket, optionally to a member, with a note.',
                permission: 'support.tickets.escalate',
                module: M,
                resource_type: 'ticket',
                input: z.object({ id: z.string().uuid(), to_membership_id: z.string().uuid().optional(), note: z.string().max(2000).optional() }),
                handler: (ctx, { idInput: tid, ...dto }) => this.tickets.escalate(ctx, tid, dto),
            },
            // --- Knowledge base ----------------------------------------------------------------
            { name: 'support_knowledge_read', description: 'Search help-center articles (any status/visibility). Filter by project_id, or project_id "none" for articles that apply to every customer.', permission: 'support.knowledge.read', module: M, resource_type: 'knowledge_article', input: ArticleQuerySchema, handler: (ctx, a) => this.knowledge.findAll(ctx, a) },
            { name: 'support_knowledge_get', description: 'Get an article with its body and versions.', permission: 'support.knowledge.read', module: M, resource_type: 'knowledge_article', input: idInput, handler: (ctx, a) => this.knowledge.findOne(ctx, a.id) },
            { name: 'support_knowledge_create', description: 'Create a draft help-center article (e.g. from a resolved ticket). Set project_id when it is about one client project; the AI assistant then uses it only for that project.', permission: 'support.knowledge.create', module: M, resource_type: 'knowledge_article', input: CreateArticleSchema, handler: (ctx, a) => this.knowledge.create(ctx, a) },
            { name: 'support_knowledge_publish', description: 'Publish an article to the help center.', permission: 'support.knowledge.publish', module: M, resource_type: 'knowledge_article', sensitive: true, input: idInput, handler: (ctx, a) => this.knowledge.publish(ctx, a.id) },
            // --- AI review queue -----------------------------------------------------------------
            { name: 'support_ai_suggestions_list', description: 'AI suggestion review queue (status PENDING by default; filter by kind, conversation, ticket).', permission: 'support.ai.use', module: M, resource_type: 'support_ai_suggestion', input: SuggestionQuerySchema, handler: (ctx, a) => this.ai.list(ctx, a) },
            {
                name: 'support_ai_suggestions_accept',
                description: 'Accept an AI suggestion, optionally edited. Reply suggestions are sent to the customer (as=AGENT) or kept as an internal note; ticket / task proposals (TICKET_CREATION, TASK_CREATION) create the item, with edited fields in work.',
                permission: 'support.ai.use',
                module: M,
                resource_type: 'support_ai_suggestion',
                sensitive: true,
                input: AcceptSuggestionSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { idInput: sid, ...dto }) => this.ai.accept(ctx, sid, dto),
            },
            // --- Tickets and tasks from messages ----------------------------------------------------
            { name: 'support_conversations_draft_work_item', description: 'Draft a ticket or task (title, description in Markdown, priority, ticket type) from one message of a conversation, ours or the customer\'s, with AI. The AI reads the messages before and after it. Returns a draft to review; nothing is created.', permission: 'support.ai.use', module: M, resource_type: 'support_conversation', input: DraftWorkItemSchema.extend({ conversation_id: z.string().uuid() }), handler: (ctx, { conversation_id, ...dto }) => this.work.draft(ctx, conversation_id, dto) },
            { name: 'support_conversations_create_ticket_from_message', description: 'Create a support ticket from a message of a conversation (linked to the conversation and the message). Project defaults to the inbox\'s project.', permission: 'support.tickets.create', module: M, resource_type: 'ticket', input: z.object({ conversation_id: z.string().uuid(), message_id: CreateWorkItemSchema.shape.message_id, ticket: WorkTicketFieldsSchema }), handler: (ctx, { conversation_id, ...dto }) => this.work.createWorkItem(ctx, conversation_id, { ...dto, kind: 'TICKET' }) },
            { name: 'support_conversations_create_task_from_message', description: 'Create a task from a message of a support conversation (linked to the conversation). Project defaults to the inbox\'s project; team to the channel\'s task team.', permission: 'tasks.tasks.create', module: M, resource_type: 'task', input: z.object({ conversation_id: z.string().uuid(), message_id: CreateWorkItemSchema.shape.message_id, task: WorkTaskFieldsSchema }), handler: (ctx, { conversation_id, ...dto }) => this.work.createWorkItem(ctx, conversation_id, { ...dto, kind: 'TASK' }) },
            { name: 'support_conversations_tasks_list', description: 'Tasks created from a support conversation.', permission: 'support.conversations.read', module: M, resource_type: 'support_conversation', input: z.object({ conversation_id: z.string().uuid() }), handler: (ctx, a) => this.work.conversationTasks(ctx, a.conversation_id) },
            { name: 'support_ai_suggestions_reject', description: 'Reject an AI suggestion with an optional note.', permission: 'support.ai.use', module: M, resource_type: 'support_ai_suggestion', input: RejectSuggestionSchema.extend({ id: z.string().uuid() }), handler: (ctx, { idInput: sid, note }) => this.ai.reject(ctx, sid, note) },
            // --- AI auto-answer -------------------------------------------------------------------
            { name: 'support_ai_sessions_list', description: 'AI auto-answer sessions of a conversation: status, turns, cited articles, handover reason, usage.', permission: 'support.conversations.read', module: M, resource_type: 'support_conversation', input: z.object({ conversation_id: z.string().uuid() }), handler: (ctx, a) => this.aiAgent.sessions(ctx, a.conversation_id) },
            { name: 'support_ai_take_over', description: 'Take a conversation over from the AI assistant (ends its active session; the customer is not messaged).', permission: 'support.conversations.reply', module: M, resource_type: 'support_conversation', input: z.object({ conversation_id: z.string().uuid() }), handler: (ctx, a) => this.aiAgent.takeOver(ctx, a.conversation_id) },
            { name: 'support_channels_read', description: 'List connected support channels (email, widget, live chat, portal, form, API, phone) with their inbox, linked form (form_id) and phone number. Use a channel id as channel_id when creating conversations or logging calls.', permission: 'support.inboxes.read', module: M, resource_type: 'support_channel', input: z.object({}), handler: (ctx) => this.inboxes.channels(ctx) },
            { name: 'support_channels_automation_get', description: 'AI auto-answer mode / threshold / max turns and office hours (with open now?) of a channel.', permission: 'support.inboxes.read', module: M, resource_type: 'support_channel', input: idInput, handler: (ctx, a) => this.inboxes.channelAutomation(ctx, a.id) },
            {
                name: 'support_channels_ai_agent_update',
                description: 'Set AI auto-answer on a channel: mode OFF | SUGGEST | AUTO_REPLY, min_confidence (0.5–0.99), max_turns, handover_phrases. AUTO_REPLY lets the AI answer customers.',
                permission: 'support.ai.configure',
                module: M,
                resource_type: 'support_channel',
                sensitive: true,
                input: ChannelAiConfigSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { idInput: cid, ...dto }) => this.inboxes.setAiAgent(ctx, cid, dto),
            },
            { name: 'support_channels_office_hours_update', description: 'Set office hours of a widget / live chat channel (organization hours or custom per weekday, time zone, offline message).', permission: 'support.inboxes.manage', module: M, resource_type: 'support_channel', input: OfficeHoursSchema.extend({ id: z.string().uuid() }), handler: (ctx, { idInput: cid, ...dto }) => this.inboxes.setOfficeHours(ctx, cid, dto) },
            { name: 'support_channels_page_rules_update', description: 'Set where a website widget shows: mode all | only | except, plus paths (* wildcard, #/... for hash routes). The site\u2019s own LogiqSupport("show" | "hide") calls override it.', permission: 'support.inboxes.manage', module: M, resource_type: 'support_channel', input: PageRulesSchema.extend({ id: z.string().uuid() }), handler: (ctx, { idInput: cid, ...dto }) => this.inboxes.setPageRules(ctx, cid, dto) },
            { name: 'support_channels_work_detection_update', description: 'Tickets and tasks from incoming customer messages on a channel: mode OFF (only the manual "Create with AI" button), SUGGEST (the AI proposes; a person accepts, edits or rejects) or AUTO (the AI creates them). kinds TICKET / TASK, min_confidence 0.5–0.99, task_team_id. Detection uses TypeSafe Jev when connected, else the text AI\'s low-cost model.', permission: 'support.ai.configure', module: M, resource_type: 'support_channel', input: WorkDetectionSchema.extend({ id: z.string().uuid() }), handler: (ctx, { idInput: cid, ...dto }) => this.inboxes.setWorkDetection(ctx, cid, dto) },
            { name: 'support_channels_delete', description: 'Remove a support channel permanently. Its conversations stay in the inbox; a widget snippet or email forwarding that points at it stops working. Cannot be undone.', permission: 'support.inboxes.manage', module: M, resource_type: 'support_channel', sensitive: true, input: idInput, handler: (ctx, a) => this.inboxes.deleteChannel(ctx, a.id) },
            // --- Incidents -----------------------------------------------------------------------
            { name: 'support_incidents_list', description: 'List incidents (status DETECTED|CONFIRMED|RESOLVED|DISMISSED, severity).', permission: 'support.tickets.read', module: M, resource_type: 'support_incident', input: IncidentQuerySchema, handler: (ctx, a) => this.incidents.findAll(ctx, a) },
            { name: 'support_incidents_get', description: 'Get an incident with its timeline and affected tickets.', permission: 'support.tickets.read', module: M, resource_type: 'support_incident', input: idInput, handler: (ctx, a) => this.incidents.findOne(ctx, a.id) },
            { name: 'support_incidents_delete', description: 'Move an incident to the Support trash (restorable with support_trash_restore until the trash period ends). Its tickets stay linked; they are unlinked, not deleted, when the incident is deleted for good.', permission: 'support.tickets.delete', module: M, resource_type: 'support_incident', sensitive: true, input: idInput, handler: (ctx, a) => this.incidents.remove(ctx, a.id) },
            // --- Email channels ------------------------------------------------------------------
            { name: 'support_channels_email_setup', description: 'Inbound webhook URL, secret status and sending connection of an email channel.', permission: 'support.inboxes.read', module: M, resource_type: 'support_channel', input: idInput, handler: (ctx, a) => this.email.setup(ctx, a.id) },
            // --- Analytics ---------------------------------------------------------------------
            { name: 'support_analytics_read', description: 'Support KPIs: volume, first response and resolution time, SLA compliance, CSAT, backlog.', permission: 'support.analytics.read', module: M, input: AnalyticsQuerySchema, handler: (ctx, a) => this.analytics.overview(ctx, a) },
        ]);
    }
}
