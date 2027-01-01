import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { ConversationsService } from './conversations/conversations.service';
import { AddParticipantSchema, ConversationQuerySchema, CreateConversationSchema, LogCallConversationSchema, LogCallSchema, PostMessageSchema, SnoozeConversationSchema, UpdateConversationSchema } from './conversations/dto/conversation.dto';
import { TicketsService } from './tickets/tickets.service';
import { CreateTicketSchema, TicketQuerySchema, TicketRelationSchema, UpdateTicketSchema } from './tickets/dto/ticket.dto';
import { KnowledgeService } from './knowledge/knowledge.service';
import { ArticleQuerySchema, CreateArticleSchema, KnowledgeSearchSchema, RestoreArticleVersionSchema, UpdateArticleSchema } from './knowledge/dto/knowledge.dto';
import { KnowledgeIndexService } from './knowledge/knowledge-index.service';
import { SupportAnalyticsService } from './analytics/analytics.service';
import { SupportAiService } from './ai/support-ai.service';
import { IncidentsService } from './incidents/incidents.service';
import { CreateIncidentSchema, IncidentQuerySchema, IncidentTicketsSchema, IncidentUpdateSchema, UpdateIncidentSchema } from './incidents/dto/incident.dto';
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
import { CsatService } from './csat/csat.service';
import { CsatQuerySchema } from './csat/dto/csat-query.schema';

const M = ModuleKey.SUPPORT;

/**
 * MCP adapter for 13 Support — same service methods and validation as REST (roles-and-permissions rule §5).
 * Inboxes, channels, agents, settings, SLA policies, ticket setup, saved replies and knowledge categories: support-setup.mcp.ts.
 */
@Injectable()
export class SupportMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly conversations: ConversationsService,
        private readonly tickets: TicketsService,
        private readonly knowledge: KnowledgeService,
        private readonly knowledgeIndex: KnowledgeIndexService,
        private readonly analytics: SupportAnalyticsService,
        private readonly ai: SupportAiService,
        private readonly incidents: IncidentsService,
        private readonly email: SupportEmailService,
        private readonly aiAgent: SupportAiAgentService,
        private readonly inboxes: InboxesService,
        private readonly work: SupportWorkService,
        private readonly csat: CsatService,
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
                handler: (ctx, { id: cid, ...dto }) => this.conversations.logCall(ctx, cid, dto),
            },
            {
                name: 'support_conversations_reply',
                description: 'Send a public reply to the customer (kind AGENT) or add a private internal note (kind INTERNAL_NOTE).',
                permission: 'support.conversations.reply',
                module: M,
                resource_type: 'support_conversation',
                sensitive: true,
                input: PostMessageSchema,
                handler: (ctx, { id: cid, ...dto }) => this.conversations.postMessage(ctx, cid, dto),
            },
            {
                name: 'support_conversations_assign',
                description: 'Assign a conversation to a member (null to unassign).',
                permission: 'support.conversations.assign',
                module: M,
                resource_type: 'support_conversation',
                input: z.object({ id: z.string().uuid(), assignee_membership_id: z.string().uuid().nullable(), team_id: z.string().uuid().nullable().optional() }),
                handler: (ctx, { id: cid, ...dto }) => this.conversations.assign(ctx, cid, dto),
            },
            { name: 'support_conversations_close', description: 'Resolve a conversation.', permission: 'support.conversations.close', module: M, resource_type: 'support_conversation', input: idInput, handler: (ctx, a) => this.conversations.close(ctx, a.id) },
            {
                name: 'support_conversations_update',
                description: 'Update a conversation: subject, priority, team, customer (company/contact), transfer to another inbox (inbox_id), or the people copied on email replies (cc_emails, replaces the list).',
                permission: 'support.conversations.update',
                module: M,
                resource_type: 'support_conversation',
                input: UpdateConversationSchema,
                handler: (ctx, { id: cid, ...dto }) => this.conversations.update(ctx, cid, dto),
            },
            {
                name: 'support_conversations_merge',
                description: 'Merge a conversation into another one (e.g. the same customer wrote twice): its messages and tickets move to into_conversation_id and it is resolved. Get candidates from other_open_conversations in support_conversations_get.',
                permission: 'support.conversations.update',
                module: M,
                resource_type: 'support_conversation',
                input: z.object({ id: z.string().uuid(), into_conversation_id: z.string().uuid() }),
                handler: (ctx, { id: cid, into_conversation_id }) => this.conversations.merge(ctx, cid, { into_conversation_id }),
            },
            // --- Tickets -----------------------------------------------------------------------
            { name: 'support_tickets_read', description: 'List tickets (state=open|closed, priority, assignee=me|unassigned|<id>, sla=breached|at_risk, company_id, requester_contact_id, project_id, search).', permission: 'support.tickets.read', module: M, resource_type: 'ticket', input: TicketQuerySchema, handler: (ctx, a) => this.tickets.findAll(ctx, a) },
            { name: 'support_tickets_get', description: 'Get one ticket by id or reference (e.g. SUP-1042) with SLA timers, tasks, history and time spent (time_spent).', permission: 'support.tickets.read', module: M, resource_type: 'ticket', input: z.object({ id_or_reference: z.string().min(1) }), handler: (ctx, a) => this.tickets.findOne(ctx, a.id_or_reference) },
            { name: 'support_tickets_create', description: 'Create a support ticket (SLA starts immediately).', permission: 'support.tickets.create', module: M, resource_type: 'ticket', input: CreateTicketSchema, handler: (ctx, a) => this.tickets.create(ctx, a) },
            { name: 'support_tickets_delete', description: 'Move a ticket to the Support trash (restorable with support_trash_restore until the trash period ends; then it is deleted with its history, SLA timers and links). Conversations stay.', permission: 'support.tickets.delete', module: M, resource_type: 'ticket', sensitive: true, input: idInput, handler: (ctx, a) => this.tickets.remove(ctx, a.id) },
            { name: 'support_tickets_update', description: 'Update ticket fields (subject, type, priority, category, team, customer, project; null clears customer/project).', permission: 'support.tickets.update', module: M, resource_type: 'ticket', input: UpdateTicketSchema, handler: (ctx, { id: tid, ...dto }) => this.tickets.update(ctx, tid, dto) },
            {
                name: 'support_tickets_change_status',
                description: 'Move a ticket to another status (see GET /support/ticket-statuses).',
                permission: 'support.tickets.update',
                module: M,
                resource_type: 'ticket',
                input: z.object({ id: z.string().uuid(), status_id: z.string().uuid(), reason: z.string().max(1000).optional(), resolution: z.string().max(10000).optional() }),
                handler: (ctx, { id: tid, ...dto }) => this.tickets.changeStatus(ctx, tid, dto),
            },
            {
                name: 'support_tickets_assign',
                description: 'Assign a ticket to a member and/or team.',
                permission: 'support.tickets.assign',
                module: M,
                resource_type: 'ticket',
                input: z.object({ id: z.string().uuid(), assignee_membership_id: z.string().uuid().nullable(), team_id: z.string().uuid().nullable().optional() }),
                handler: (ctx, { id: tid, ...dto }) => this.tickets.assign(ctx, tid, dto),
            },
            {
                name: 'support_tickets_reply',
                description: 'Reply to the ticket requester (AGENT) or add an internal note.',
                permission: 'support.conversations.reply',
                module: M,
                resource_type: 'ticket',
                sensitive: true,
                input: z.object({ id: z.string().uuid(), kind: z.enum(['AGENT', 'INTERNAL_NOTE']), body: z.string().min(1).max(50000) }),
                handler: (ctx, { id: tid, ...dto }) => this.tickets.reply(ctx, tid, dto),
            },
            {
                name: 'support_tickets_convert_to_task',
                description: 'Convert a ticket into a Task with a permanent link (idempotent).',
                permission: 'support.tickets.convert_to_task',
                module: M,
                resource_type: 'ticket',
                sensitive: true,
                input: z.object({ id: z.string().uuid(), title: z.string().max(300).optional(), project_id: z.string().uuid().optional(), team_id: z.string().uuid().optional(), assignee_membership_id: z.string().uuid().optional() }),
                handler: (ctx, { id: tid, ...dto }) => this.tickets.convertToTask(ctx, tid, dto),
            },
            {
                name: 'support_tickets_merge',
                description: 'Merge a duplicate ticket into another one.',
                permission: 'support.tickets.merge',
                module: M,
                resource_type: 'ticket',
                sensitive: true,
                input: z.object({ id: z.string().uuid(), into_ticket_id: z.string().uuid() }),
                handler: (ctx, { id: tid, ...dto }) => this.tickets.merge(ctx, tid, dto),
            },
            {
                name: 'support_tickets_escalate',
                description: 'Escalate a ticket, optionally to a member, with a note.',
                permission: 'support.tickets.escalate',
                module: M,
                resource_type: 'ticket',
                input: z.object({ id: z.string().uuid(), to_membership_id: z.string().uuid().optional(), note: z.string().max(2000).optional() }),
                handler: (ctx, { id: tid, ...dto }) => this.tickets.escalate(ctx, tid, dto),
            },
            // --- Knowledge base ----------------------------------------------------------------
            { name: 'support_knowledge_read', description: 'List help-center articles (any status/visibility), with a keyword filter in search. To find articles that answer a question, use support_knowledge_search. Filter by project_id, or project_id "none" for articles that apply to every customer.', permission: 'support.knowledge.read', module: M, resource_type: 'knowledge_article', input: ArticleQuerySchema, handler: (ctx, a) => this.knowledge.findAll(ctx, a) },
            { name: 'support_knowledge_search', description: 'Find published help-center articles that answer a question, by meaning (semantic search; the wording does not need to match). Returns articles with score and best matching passage. Use it to answer customer or colleague questions from the knowledge base; support_knowledge_read is for listing and filtering articles.', permission: 'support.knowledge.read', module: M, resource_type: 'knowledge_article', input: KnowledgeSearchSchema, handler: (ctx, a) => this.knowledgeIndex.searchForStaff(ctx, a) },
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
                handler: (ctx, { id: sid, ...dto }) => this.ai.accept(ctx, sid, dto),
            },
            // --- Tickets and tasks from messages ----------------------------------------------------
            { name: 'support_conversations_draft_work_item', description: 'Draft a ticket or task (title, description in Markdown, priority, ticket type) from one message of a conversation, ours or the customer\'s, with AI. The AI reads the messages before and after it. Returns a draft to review; nothing is created.', permission: 'support.ai.use', module: M, resource_type: 'support_conversation', input: DraftWorkItemSchema.extend({ conversation_id: z.string().uuid() }), handler: (ctx, { conversation_id, ...dto }) => this.work.draft(ctx, conversation_id, dto) },
            { name: 'support_conversations_create_ticket_from_message', description: 'Create a support ticket from a message of a conversation (linked to the conversation and the message). Project defaults to the inbox\'s project.', permission: 'support.tickets.create', module: M, resource_type: 'ticket', input: z.object({ conversation_id: z.string().uuid(), message_id: CreateWorkItemSchema.shape.message_id, ticket: WorkTicketFieldsSchema }), handler: (ctx, { conversation_id, ...dto }) => this.work.createWorkItem(ctx, conversation_id, { ...dto, kind: 'TICKET' }) },
            { name: 'support_conversations_create_task_from_message', description: 'Create a task from a message of a support conversation (linked to the conversation). Project defaults to the inbox\'s project; team to the channel\'s task team.', permission: 'tasks.tasks.create', module: M, resource_type: 'task', input: z.object({ conversation_id: z.string().uuid(), message_id: CreateWorkItemSchema.shape.message_id, task: WorkTaskFieldsSchema }), handler: (ctx, { conversation_id, ...dto }) => this.work.createWorkItem(ctx, conversation_id, { ...dto, kind: 'TASK' }) },
            { name: 'support_conversations_tasks_list', description: 'Tasks created from a support conversation.', permission: 'support.conversations.read', module: M, resource_type: 'support_conversation', input: z.object({ conversation_id: z.string().uuid() }), handler: (ctx, a) => this.work.conversationTasks(ctx, a.conversation_id) },
            { name: 'support_ai_suggestions_reject', description: 'Reject an AI suggestion with an optional note.', permission: 'support.ai.use', module: M, resource_type: 'support_ai_suggestion', input: RejectSuggestionSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id: sid, note }) => this.ai.reject(ctx, sid, note) },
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
                handler: (ctx, { id: cid, ...dto }) => this.inboxes.setAiAgent(ctx, cid, dto),
            },
            { name: 'support_channels_office_hours_update', description: 'Set office hours of a widget / live chat channel (organization hours or custom per weekday, time zone, offline message).', permission: 'support.inboxes.manage', module: M, resource_type: 'support_channel', input: OfficeHoursSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id: cid, ...dto }) => this.inboxes.setOfficeHours(ctx, cid, dto) },
            { name: 'support_channels_page_rules_update', description: 'Set where a website widget shows: mode all | only | except, plus paths (* wildcard, #/... for hash routes). The site\u2019s own LogiqSupport("show" | "hide") calls override it.', permission: 'support.inboxes.manage', module: M, resource_type: 'support_channel', input: PageRulesSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id: cid, ...dto }) => this.inboxes.setPageRules(ctx, cid, dto) },
            { name: 'support_channels_work_detection_update', description: 'Tickets and tasks from incoming customer messages on a channel: mode OFF (only the manual "Create with AI" button), SUGGEST (the AI proposes; a person accepts, edits or rejects) or AUTO (the AI creates them). kinds TICKET / TASK, min_confidence 0.5–0.99, task_team_id. Detection uses TypeSafe Jev when connected, else the text AI\'s low-cost model.', permission: 'support.ai.configure', module: M, resource_type: 'support_channel', input: WorkDetectionSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id: cid, ...dto }) => this.inboxes.setWorkDetection(ctx, cid, dto) },
            { name: 'support_channels_delete', description: 'Remove a support channel permanently. Its conversations stay in the inbox; a widget snippet or email forwarding that points at it stops working. Cannot be undone.', permission: 'support.inboxes.manage', module: M, resource_type: 'support_channel', sensitive: true, input: idInput, handler: (ctx, a) => this.inboxes.deleteChannel(ctx, a.id) },
            // --- Incidents -----------------------------------------------------------------------
            { name: 'support_incidents_list', description: 'List incidents (status DETECTED|CONFIRMED|RESOLVED|DISMISSED, severity).', permission: 'support.tickets.read', module: M, resource_type: 'support_incident', input: IncidentQuerySchema, handler: (ctx, a) => this.incidents.findAll(ctx, a) },
            { name: 'support_incidents_get', description: 'Get an incident with its timeline and affected tickets.', permission: 'support.tickets.read', module: M, resource_type: 'support_incident', input: idInput, handler: (ctx, a) => this.incidents.findOne(ctx, a.id) },
            { name: 'support_incidents_delete', description: 'Move an incident to the Support trash (restorable with support_trash_restore until the trash period ends). Its tickets stay linked; they are unlinked, not deleted, when the incident is deleted for good.', permission: 'support.tickets.delete', module: M, resource_type: 'support_incident', sensitive: true, input: idInput, handler: (ctx, a) => this.incidents.remove(ctx, a.id) },
            // --- Email channels ------------------------------------------------------------------
            { name: 'support_channels_email_setup', description: 'Inbound webhook URL, secret status and sending connection of an email channel.', permission: 'support.inboxes.read', module: M, resource_type: 'support_channel', input: idInput, handler: (ctx, a) => this.email.setup(ctx, a.id) },
            // --- Analytics ---------------------------------------------------------------------
            { name: 'support_analytics_read', description: 'Support KPIs: volume, first response and resolution time, SLA compliance, CSAT, backlog.', permission: 'support.analytics.read', module: M, input: AnalyticsQuerySchema, handler: (ctx, a) => this.analytics.overview(ctx, a) },
            // --- Conversations: status, participants, counts --------------------------------------
            { name: 'support_conversations_counts', description: 'Badge counts of the inbox views within your scope: all, mine, unassigned, mentions (open and pending), snoozed, and unread (the customer wrote after you last read).', permission: 'support.conversations.read', module: M, resource_type: 'support_conversation', input: z.object({}), handler: (ctx) => this.conversations.counts(ctx) },
            { name: 'support_conversations_snooze', description: 'Snooze a conversation until a future time (until, ISO 8601); it reopens then or when the customer writes.', permission: 'support.conversations.update', module: M, resource_type: 'support_conversation', input: SnoozeConversationSchema, handler: (ctx, { id, until }) => this.conversations.snooze(ctx, id, until) },
            { name: 'support_conversations_set_pending', description: 'Set a conversation to PENDING (waiting on the customer) and clear any snooze; the next customer message sets it back to OPEN.', permission: 'support.conversations.update', module: M, resource_type: 'support_conversation', input: idInput, handler: (ctx, a) => this.conversations.setPending(ctx, a.id) },
            { name: 'support_conversations_reopen', description: 'Set a resolved, pending or snoozed conversation back to OPEN. Use support_conversations_close to resolve.', permission: 'support.conversations.close', module: M, resource_type: 'support_conversation', input: idInput, handler: (ctx, a) => this.conversations.reopen(ctx, a.id) },
            { name: 'support_conversations_participants_add', description: 'Add a member to a conversation (role COLLABORATOR by default) so they follow it.', permission: 'support.conversations.update', module: M, resource_type: 'support_conversation', input: AddParticipantSchema, handler: (ctx, { id, ...dto }) => this.conversations.addParticipant(ctx, id, dto) },
            { name: 'support_conversations_participants_remove', description: 'Remove a member (membership_id) from a conversation\'s participants.', permission: 'support.conversations.update', module: M, resource_type: 'support_conversation', input: z.object({ id: z.string().uuid(), membership_id: z.string().uuid() }), handler: (ctx, a) => this.conversations.removeParticipant(ctx, a.id, a.membership_id) },
            // --- Tickets: counts, thread, followers, links, archive ---------------------------------
            { name: 'support_tickets_counts', description: 'Number of tickets in each standard view within your scope (open, mine, unassigned, SLA at risk / breached…), excluding archived and merged tickets.', permission: 'support.tickets.read', module: M, resource_type: 'ticket', input: z.object({}), handler: (ctx) => this.tickets.counts(ctx) },
            { name: 'support_tickets_messages_list', description: 'Full thread of a ticket, oldest first: every message of its primary and linked conversations (customer messages, replies, AI replies, internal notes, system messages).', permission: 'support.tickets.read', module: M, resource_type: 'ticket', input: idInput, handler: (ctx, a) => this.tickets.messages(ctx, a.id) },
            { name: 'support_tickets_follow', description: 'Add a follower to a ticket (membership_id; default you). Followers are notified about changes; adding another member needs support.tickets.update.', permission: 'support.tickets.read', module: M, resource_type: 'ticket', input: z.object({ id: z.string().uuid(), membership_id: z.string().uuid().optional() }), handler: (ctx, a) => this.tickets.follow(ctx, a.id, a.membership_id) },
            { name: 'support_tickets_unfollow', description: 'Remove a follower (membership_id) from a ticket.', permission: 'support.tickets.read', module: M, resource_type: 'ticket', input: z.object({ id: z.string().uuid(), membership_id: z.string().uuid() }), handler: (ctx, a) => this.tickets.unfollow(ctx, a.id, a.membership_id) },
            { name: 'support_tickets_relations_add', description: 'Relate a ticket to another one (type RELATED, DUPLICATE_OF, BLOCKS or SAME_INCIDENT, read from this ticket to target_ticket_id).', permission: 'support.tickets.update', module: M, resource_type: 'ticket', input: TicketRelationSchema, handler: (ctx, { id, ...dto }) => this.tickets.addRelation(ctx, id, dto) },
            { name: 'support_tickets_relations_remove', description: 'Remove a relation (relation_id from support_tickets_get) between two tickets.', permission: 'support.tickets.update', module: M, resource_type: 'ticket', input: z.object({ id: z.string().uuid(), relation_id: z.string().uuid() }), handler: (ctx, a) => this.tickets.removeRelation(ctx, a.id, a.relation_id) },
            { name: 'support_tickets_conversations_link', description: 'Link a support conversation (conversation_id) to a ticket.', permission: 'support.tickets.update', module: M, resource_type: 'ticket', input: z.object({ id: z.string().uuid(), conversation_id: z.string().uuid() }), handler: (ctx, a) => this.tickets.linkConversation(ctx, a.id, a.conversation_id) },
            { name: 'support_tickets_tasks_link', description: 'Link an existing task (task_id) to a ticket. Use support_tickets_convert_to_task to create a new task.', permission: 'support.tickets.update', module: M, resource_type: 'ticket', input: z.object({ id: z.string().uuid(), task_id: z.string().uuid() }), handler: (ctx, a) => this.tickets.linkTask(ctx, a.id, a.task_id) },
            { name: 'support_tickets_tasks_unlink', description: 'Unlink a task (task_id) from a ticket; the task itself stays.', permission: 'support.tickets.update', module: M, resource_type: 'ticket', input: z.object({ id: z.string().uuid(), task_id: z.string().uuid() }), handler: (ctx, a) => this.tickets.unlinkTask(ctx, a.id, a.task_id) },
            { name: 'support_tickets_archive', description: 'Archive a ticket: it leaves the default lists (support_tickets_read with archived=true) and its SLA timers are cancelled. Restore with support_tickets_restore.', permission: 'support.tickets.archive', module: M, resource_type: 'ticket', input: idInput, handler: (ctx, a) => this.tickets.archive(ctx, a.id) },
            { name: 'support_tickets_restore', description: 'Bring an archived ticket back into the lists (SLA timers are not restarted). Tickets in the trash are restored with support_trash_restore.', permission: 'support.tickets.archive', module: M, resource_type: 'ticket', input: idInput, handler: (ctx, a) => this.tickets.restore(ctx, a.id) },
            // --- Knowledge base: article lifecycle -------------------------------------------------
            { name: 'support_knowledge_update', description: 'Edit a knowledge base article (title, slug, summary, body, category, project, visibility, FAQ, locale, keywords, SEO). Title, summary or body changes create a version with change_note; changes to a published article go live at once.', permission: 'support.knowledge.update', module: M, resource_type: 'knowledge_article', input: UpdateArticleSchema, handler: (ctx, { id, ...dto }) => this.knowledge.update(ctx, id, dto) },
            { name: 'support_knowledge_submit_review', description: 'Move a draft or archived article to IN_REVIEW so someone who can publish reviews it.', permission: 'support.knowledge.update', module: M, resource_type: 'knowledge_article', input: idInput, handler: (ctx, a) => this.knowledge.submitReview(ctx, a.id) },
            { name: 'support_knowledge_unpublish', description: 'Move a published article back to DRAFT: it leaves the help center and the portal at once. Content and versions are kept.', permission: 'support.knowledge.publish', module: M, resource_type: 'knowledge_article', sensitive: true, input: idInput, handler: (ctx, a) => this.knowledge.unpublish(ctx, a.id) },
            { name: 'support_knowledge_archive', description: 'Archive an article: it leaves the help center, the portal and the default list (support_knowledge_read with archived=true). Undo with support_knowledge_unarchive.', permission: 'support.knowledge.archive', module: M, resource_type: 'knowledge_article', input: idInput, handler: (ctx, a) => this.knowledge.archive(ctx, a.id) },
            { name: 'support_knowledge_unarchive', description: 'Bring an archived article back as a DRAFT; it stays out of the help center until published again.', permission: 'support.knowledge.archive', module: M, resource_type: 'knowledge_article', input: idInput, handler: (ctx, a) => this.knowledge.unarchive(ctx, a.id) },
            { name: 'support_knowledge_delete', description: 'Move an article to the Support trash: it leaves the help center, portal and AI assistant at once (restorable with support_trash_restore until the trash period ends).', permission: 'support.knowledge.delete', module: M, resource_type: 'knowledge_article', sensitive: true, input: idInput, handler: (ctx, a) => this.knowledge.remove(ctx, a.id) },
            { name: 'support_knowledge_version_get', description: 'Get one earlier version of an article (version number from support_knowledge_get).', permission: 'support.knowledge.read', module: M, resource_type: 'knowledge_article', input: z.object({ id: z.string().uuid(), version: z.number().int().min(1) }), handler: (ctx, a) => this.knowledge.version(ctx, a.id, a.version) },
            { name: 'support_knowledge_version_restore', description: 'Copy an earlier version back into the article, saved as a new version.', permission: 'support.knowledge.update', module: M, resource_type: 'knowledge_article', input: RestoreArticleVersionSchema, handler: (ctx, a) => this.knowledge.restoreVersion(ctx, a.id, a.version) },
            // --- Incidents: create, update, tickets, status updates ----------------------------------
            { name: 'support_incidents_create', description: 'Open an incident (title, description, severity MINOR | MAJOR | CRITICAL, affected services, tickets, owner, project) to group tickets about one problem.', permission: 'support.tickets.update', module: M, resource_type: 'support_incident', input: CreateIncidentSchema, handler: (ctx, a) => this.incidents.create(ctx, a) },
            { name: 'support_incidents_update', description: 'Update an incident; status CONFIRMED, DISMISSED or RESOLVED (sets resolved_at). ticket_ids are added to the linked tickets.', permission: 'support.tickets.update', module: M, resource_type: 'support_incident', input: UpdateIncidentSchema, handler: (ctx, { id, ...dto }) => this.incidents.update(ctx, id, dto) },
            { name: 'support_incidents_tickets_attach', description: 'Link tickets (ticket_ids, up to 500) to an incident.', permission: 'support.tickets.update', module: M, resource_type: 'support_incident', input: IncidentTicketsSchema, handler: (ctx, a) => this.incidents.attachTickets(ctx, a.id, a.ticket_ids) },
            { name: 'support_incidents_tickets_detach', description: 'Unlink one ticket (ticket_id) from an incident.', permission: 'support.tickets.update', module: M, resource_type: 'support_incident', input: z.object({ id: z.string().uuid(), ticket_id: z.string().uuid() }), handler: (ctx, a) => this.incidents.detachTicket(ctx, a.id, a.ticket_id) },
            { name: 'support_incidents_updates_post', description: 'Post a status update on an incident (status INVESTIGATING | IDENTIFIED | MONITORING | RESOLVED; RESOLVED also resolves it). customer_visible: true publishes it to customers in the portal (needs support.incidents.publish).', permission: 'support.tickets.update', module: M, resource_type: 'support_incident', sensitive: true, input: IncidentUpdateSchema, handler: (ctx, { id, ...dto }) => this.incidents.postUpdate(ctx, id, dto) },
            // --- AI assist ------------------------------------------------------------------------
            { name: 'support_ai_status_get', description: 'Whether the organization\'s AI is connected, the AI agent switch, whether AI replies need approval, and the number of pending AI suggestions.', permission: 'support.ai.use', any_permissions: ['support.ai.configure', 'support.conversations.read'], module: M, input: z.object({}), handler: (ctx) => this.ai.status(ctx) },
            { name: 'support_ai_suggest_reply', description: 'Draft a reply to the customer with AI from the conversation and matching knowledge base articles. Nothing is sent; post it with support_conversations_reply.', permission: 'support.ai.use', module: M, resource_type: 'support_conversation', input: z.object({ conversation_id: z.string().uuid() }), handler: (ctx, a) => this.ai.suggestReply(ctx, a.conversation_id) },
            { name: 'support_ai_summarize', description: 'Summarize a conversation with AI in 3–5 bullet points (problem, what was tried, state, next step) and store it as the conversation summary.', permission: 'support.ai.use', module: M, resource_type: 'support_conversation', input: z.object({ conversation_id: z.string().uuid() }), handler: (ctx, a) => this.ai.summarize(ctx, a.conversation_id) },
            // --- CSAT -----------------------------------------------------------------------------
            { name: 'support_csat_summary', description: 'CSAT figures for a period (from, to; agent_membership_id, company_id): responses, requested surveys, response rate, average, csat_percent (ratings 4–5) and distribution over ratings 1–5.', permission: 'support.csat.read', module: M, resource_type: 'support_csat_rating', input: CsatQuerySchema, handler: (ctx, a) => this.csat.summary(ctx, a) },
            { name: 'support_csat_ratings_list', description: 'List CSAT ratings with comments (filter by from, to, agent_membership_id, company_id, rating 1–5).', permission: 'support.csat.read', module: M, resource_type: 'support_csat_rating', input: CsatQuerySchema, handler: (ctx, a) => this.csat.ratings(ctx, a) },
        ]);
    }
}
