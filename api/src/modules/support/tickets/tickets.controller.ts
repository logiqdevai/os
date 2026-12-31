import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { TicketsService } from './tickets.service';
import { TicketConfigService } from './ticket-config.service';
import {
    AssignTicketDto,
    ChangeTicketStatusDto,
    ConvertToTaskDto,
    CreateTicketDto,
    EscalateTicketDto,
    FollowerDto,
    LinkConversationDto,
    LinkTaskDto,
    MergeTicketDto,
    TicketQuery,
    TicketQuerySchema,
    TicketRelationDto,
    TicketReplyDto,
    UpdateTicketDto,
} from './dto/ticket.dto';
import { ArchiveTicketStatusDto, CreateTicketCategoryDto, CreateTicketStatusDto, ReorderDto, UpdateTicketCategoryDto, UpdateTicketStatusDto } from './dto/ticket-config.dto';

const TICKET_ID = { name: 'id', description: 'ID of the ticket (UUID).' };

@ApiTags('Support · Tickets')
@ApiBearerAuth()
@Controller('support/tickets')
@UseGuards(JwtGuard, PermissionsGuard)
export class TicketsController {
    constructor(private readonly tickets: TicketsService) { }

    @Get()
    @RequirePermission('support.tickets.read')
    @ApiOperation({
        summary: 'List tickets',
        description: [
            'Returns a paginated list of tickets, newest first by default. Merged tickets are never listed, and archived tickets are only returned with `archived=true`.',
            '',
            '**Filters.** Combine `state` (`open` or `closed`), `status_id`, `status_category`, `priority`, `type`, `source`, `assignee` (`me`, `unassigned` or a membership ID), `sla` (`breached`, `at_risk`, `ok`), and the inbox, team, category, customer, requester, project and incident IDs. `status_category` and `priority` accept comma-separated lists.',
            '',
            '**Search.** `search` matches the reference, subject, description, requester email and customer name (case-insensitive).',
            '',
            '**Sorting.** `order_by` accepts `created_at`, `updated_at`, `priority`, `resolution_due_at`, `first_response_due_at` and `number`.',
            '',
            '**Visibility.** With organization-wide scope on `support.tickets.read` you see every ticket. Otherwise you see tickets in your branches, teams (ticket or inbox team), projects, customers or explicitly granted tickets, plus tickets assigned to you.',
            '',
            'Each row includes the status, category, inbox, team, assignee, customer, requester, project and counts of linked tasks and followers.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TicketQuerySchema)) q: TicketQuery) {
        return this.tickets.findAll(ctx, q);
    }

    @Get('counts')
    @RequirePermission('support.tickets.read')
    @ApiOperation({
        summary: 'Get ticket view counts',
        description: [
            'Returns the number of tickets in each standard view, within your visibility scope and excluding archived and merged tickets:',
            '',
            '- `open`: every ticket in an open status category',
            '- `mine`: open tickets assigned to you',
            '- `unassigned`: open tickets without an assignee',
            '- `breached` / `at_risk`: open tickets whose SLA is breached or at risk',
            '- `resolved`: tickets in a resolved or closed status',
        ].join('\n'),
    })
    counts(@CurrentOrg() ctx: OrgContext) {
        return this.tickets.counts(ctx);
    }

    @Get(':idOrReference')
    @RequirePermission('support.tickets.read')
    @ApiParam({ name: 'idOrReference', description: 'ID of the ticket (UUID) or its reference, such as `SUP-1042` (case-insensitive).' })
    @ApiOperation({
        summary: 'Get a ticket',
        description: [
            'Returns one ticket with everything needed for a detail view: status, SLA policy and timers, followers, linked tasks (with their identifier), ticket relations in both directions, the linked incident, primary and linked conversations, the last 50 status changes, the latest 3 CSAT ratings and attachments.',
            '',
            'The response also includes `time_spent` (total and billable minutes logged against the ticket, and the number of entries) and `following`, which tells whether you follow the ticket. An incident that is in the trash is returned as `null`.',
            '',
            'Answers `404` `ticket_not_found` when the ticket does not exist or is outside your visibility scope.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('idOrReference') idOrReference: string) {
        return this.tickets.findOne(ctx, idOrReference);
    }

    @Get(':id/messages')
    @RequirePermission('support.tickets.read')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'List ticket messages',
        description: [
            'Returns the full thread of a ticket, oldest first: every message of its primary conversation and of all linked conversations, including customer messages, agent replies, AI replies, internal notes and system messages. Each message includes its author and attachments.',
            '',
            'Returns an empty array when the ticket has no conversation yet. Archived tickets answer `404` `ticket_not_found`.',
        ].join('\n'),
    })
    messages(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.tickets.messages(ctx, id);
    }

    @Post()
    @RequirePermission('support.tickets.create')
    @ApiOperation({
        summary: 'Create a ticket',
        description: [
            'Opens a ticket and gives it the next reference from the ticket numbering sequence (for example `SUP-1042`). SLA timers for first response and resolution start immediately.',
            '',
            '**Defaults.** Fields you leave out are filled from, in order, the category defaults, the conversation in `conversation_id`, the inbox and the support settings: priority falls back to `NORMAL`, type to `QUESTION`, status to the default status. An inbox that serves one project gives the ticket that project and its customer. A requester contact fills in the customer, email and name. The source is `CONVERSATION` when created from a conversation, `API` for API keys, `AI_AGENT` for AI agents and `MANUAL` otherwise.',
            '',
            '**SLA policy.** Resolved from `sla_policy_id`, then the category default, the inbox default, the first policy whose conditions match, and finally the default policy.',
            '',
            'You and the assignee become followers. Assigning someone other than yourself needs `support.tickets.assign` (`403` `permission_denied`). Records an audit event and publishes `support.ticket.created`.',
            '',
            '**Errors.** `404` `reference_not_found` when a referenced status, category, inbox, team, member, branch, contact, customer, project or SLA policy does not exist; `400` `ticket_project_customer_mismatch` when the project belongs to another customer.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTicketDto) {
        return this.tickets.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('support.tickets.update')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Update a ticket',
        description: [
            'Updates the fields you send and returns the full ticket. Status and assignee have their own endpoints; the source cannot be changed.',
            '',
            '**SLA.** Changing `sla_policy_id` restarts the SLA timers with the new policy; changing `priority` recalculates the due dates of the running timers.',
            '',
            '**Customer and project.** A project must belong to the ticket customer (`400` `ticket_project_customer_mismatch`). Picking a project on a ticket without a customer sets the customer from the project; changing the customer clears a project that belongs to another customer.',
            '',
            'Records an audit event with the changed fields and publishes `support.ticket.priority_changed` when the priority changed, `support.ticket.updated` otherwise. Answers `404` `reference_not_found` for unknown references and `404` `ticket_not_found` for archived tickets.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTicketDto) {
        return this.tickets.update(ctx, id, dto);
    }

    @Post(':id/status')
    @RequirePermission('support.tickets.update')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Change the status of a ticket',
        description: [
            'Moves the ticket to another status and returns the updated ticket. When the current status restricts its allowed transitions, moving to a status outside that list answers `400` `ticket_transition_not_allowed`. Moving to the current status changes nothing.',
            '',
            '**Lifecycle.** A `RESOLVED` status sets `resolved_at` and stores `resolution`; `CLOSED` sets `closed_at`. Moving out of a resolved or closed status reopens the ticket: `reopen_count` goes up and the resolution timestamps are cleared. Statuses with `pauses_sla` pause the SLA timers until the ticket leaves them.',
            '',
            '**Side effects.** Every change is written to the status history and the audit log, and publishes `support.ticket.resolved`, `support.ticket.closed`, `support.ticket.reopened` or `support.ticket.status_changed`. Resolving requests a CSAT rating from the requester when CSAT is enabled in the support settings.',
            '',
            'Answers `404` `ticket_status_not_found` for an unknown or archived status.',
        ].join('\n'),
    })
    status(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ChangeTicketStatusDto) {
        return this.tickets.changeStatus(ctx, id, dto);
    }

    @Post(':id/assign')
    @RequirePermission('support.tickets.assign')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Assign a ticket',
        description: [
            'Sets the assignee and, optionally, the team of a ticket and returns the updated ticket. Send `assignee_membership_id: null` to unassign; send `team_id: null` to clear the team, or leave it out to keep it.',
            '',
            'The new assignee becomes a follower and is also set as the assignee of the primary conversation. Records an audit event and publishes `support.ticket.assigned` with the previous and new assignee.',
            '',
            'Answers `404` `membership_not_found` when the member is not an active member of the organization, and `404` `reference_not_found` for an unknown team.',
        ].join('\n'),
    })
    assign(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignTicketDto) {
        return this.tickets.assign(ctx, id, dto);
    }

    @Post(':id/escalate')
    @RequirePermission('support.tickets.escalate')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Escalate a ticket',
        description: [
            'Raises the escalation level of the ticket by one and records when it was escalated. With `to_membership_id`, the ticket is reassigned to that member, who also becomes a follower. With `note`, an internal note starting with "Escalated:" is added to the thread and mentions the new assignee.',
            '',
            'Records an audit event and publishes `support.ticket.escalated` with the new level. Answers `409` `ticket_merged` for a ticket that was merged into another one, and `404` `membership_not_found` when the member is not active.',
        ].join('\n'),
    })
    escalate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EscalateTicketDto) {
        return this.tickets.escalate(ctx, id, dto);
    }

    @Post(':id/merge')
    @RequirePermission('support.tickets.merge')
    @ApiParam({ name: 'id', description: 'ID of the ticket to merge away (UUID). It is closed as a duplicate.' })
    @ApiOperation({
        summary: 'Merge a ticket into another',
        description: [
            'Merges this ticket into `into_ticket_id` and returns the target ticket. The source ticket moves to the closed status, is marked as merged and gets a `DUPLICATE_OF` relation to the target. Its conversations are linked to the target, and its followers are added to the target. Merged tickets disappear from ticket lists.',
            '',
            'Records an audit event and publishes `support.ticket.merged`.',
            '',
            '**Errors.** `400` `merge_same` when both IDs are equal; `409` `merge_source_merged` when the source was already merged; `409` `merge_target_merged` when the target was itself merged.',
        ].join('\n'),
    })
    merge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MergeTicketDto) {
        return this.tickets.merge(ctx, id, dto);
    }

    @Post(':id/replies')
    @RequirePermission('support.conversations.reply')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Reply to a ticket',
        description: [
            'Posts a message on the primary conversation of the ticket and returns it. `kind: AGENT` sends a public reply to the requester through the conversation channel (by email on email conversations); `kind: INTERNAL_NOTE` adds a private note that only your team sees, and the members in `mentions` are notified. The first public reply records the SLA first response and moves a `NEW` ticket to an `OPEN` status.',
            '',
            'A ticket created without a conversation gets one on its first reply, on the ticket channel (portal when the requester is a portal user, email otherwise).',
            '',
            'Send `then_status_id` to move the ticket to another status in the same call; this needs `support.tickets.update` (`403` `permission_denied`), follows the workflow transition rules and has the same side effects as changing the status. Answers `404` `ticket_status_not_found` for an unknown or archived status.',
        ].join('\n'),
    })
    reply(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TicketReplyDto) {
        return this.tickets.reply(ctx, id, dto);
    }

    @Post(':id/followers')
    @RequirePermission('support.tickets.read')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Follow a ticket',
        description: [
            'Adds a follower to the ticket. Followers are notified about changes. Leave out `membership_id` to follow the ticket yourself; adding another member needs `support.tickets.update` (`403` `permission_denied`).',
            '',
            'Adding an existing follower is a no-op. Records an audit event. Answers `404` `membership_not_found` for an unknown member.',
        ].join('\n'),
    })
    follow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FollowerDto) {
        return this.tickets.follow(ctx, id, dto.membership_id);
    }

    @Delete(':id/followers/:membershipId')
    @RequirePermission('support.tickets.read')
    @ApiParam(TICKET_ID)
    @ApiParam({ name: 'membershipId', description: 'Membership ID of the follower to remove (UUID).' })
    @ApiOperation({
        summary: 'Unfollow a ticket',
        description: 'Removes a follower from the ticket. You can always remove yourself; removing another member needs `support.tickets.update` (`403` `permission_denied`). Removing someone who does not follow the ticket still succeeds. Records an audit event.',
    })
    unfollow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('membershipId', ParseUUIDPipe) membershipId: string) {
        return this.tickets.unfollow(ctx, id, membershipId);
    }

    @Post(':id/relations')
    @RequirePermission('support.tickets.update')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Relate two tickets',
        description: [
            'Creates a relation from this ticket to `target_ticket_id` and returns it. Types: `RELATED`, `DUPLICATE_OF`, `BLOCKS` (this ticket blocks the target) and `SAME_INCIDENT`.',
            '',
            'Idempotent: creating an existing relation returns it unchanged. Both tickets must be within your visibility scope. Records an audit event. Answers `400` `relation_self` when a ticket is related to itself.',
        ].join('\n'),
    })
    addRelation(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TicketRelationDto) {
        return this.tickets.addRelation(ctx, id, dto);
    }

    @Delete(':id/relations/:relationId')
    @RequirePermission('support.tickets.update')
    @ApiParam(TICKET_ID)
    @ApiParam({ name: 'relationId', description: 'ID of the relation (UUID). The ticket may be either side of it.' })
    @ApiOperation({
        summary: 'Remove a ticket relation',
        description: 'Deletes a relation where this ticket is the source or the target. Records an audit event. Answers `404` `relation_not_found` when the relation does not exist on this ticket.',
    })
    removeRelation(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('relationId', ParseUUIDPipe) relationId: string) {
        return this.tickets.removeRelation(ctx, id, relationId);
    }

    @Post(':id/conversations')
    @RequirePermission('support.tickets.update')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Link a conversation to a ticket',
        description: 'Attaches a support conversation to the ticket so its messages appear in the ticket thread. On a ticket without a conversation, it becomes the primary conversation (replies go there); otherwise it is added as a linked conversation. Linking twice is a no-op. Records an audit event.',
    })
    linkConversation(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LinkConversationDto) {
        return this.tickets.linkConversation(ctx, id, dto.conversation_id);
    }

    @Post(':id/convert-to-task')
    @RequirePermission('support.tickets.convert_to_task')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Convert a ticket to a task',
        description: [
            'Creates a task from the ticket and links the two permanently. The caller also needs `tasks.tasks.create` (`403` `permission_denied`). Returns the task with its `identifier`.',
            '',
            '**Defaults.** Title and description come from the ticket (the description ends with a reference to the ticket). The project falls back to the ticket project, then the category default project; the team to the ticket team. The task priority follows the priority mapping in the support settings, or `LOW`→`LOW`, `NORMAL`→`MEDIUM`, `HIGH`→`HIGH`, `URGENT`→`URGENT`. The task is hidden from customers unless `customer_visible` is `true`.',
            '',
            'A system message is added to the ticket thread. Records an audit event and publishes `support.ticket.converted_to_task` and `tasks.task.created`.',
            '',
            'A ticket can be converted only once: a second call answers `409` `ticket_already_converted` with the existing `task_id`.',
        ].join('\n'),
    })
    convert(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertToTaskDto) {
        return this.tickets.convertToTask(ctx, id, dto);
    }

    @Post(':id/tasks')
    @RequirePermission('support.tickets.update')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Link a task to a ticket',
        description: 'Links an existing task to the ticket; the link is visible from both the ticket and the task. Linking twice is a no-op. Records an audit event. Answers `404` `task_not_found` when the task does not exist in the organization.',
    })
    linkTask(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LinkTaskDto) {
        return this.tickets.linkTask(ctx, id, dto.task_id);
    }

    @Delete(':id/tasks/:taskId')
    @RequirePermission('support.tickets.update')
    @ApiParam(TICKET_ID)
    @ApiParam({ name: 'taskId', description: 'ID of the linked task (UUID).' })
    @ApiOperation({
        summary: 'Unlink a task from a ticket',
        description: 'Removes the link between the ticket and the task on both sides, including the link created by a conversion. The task itself is kept. Records an audit event.',
    })
    unlinkTask(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('taskId', ParseUUIDPipe) taskId: string) {
        return this.tickets.unlinkTask(ctx, id, taskId);
    }

    @Post(':id/archive')
    @RequirePermission('support.tickets.archive')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Archive a ticket',
        description: 'Archives the ticket: it leaves the default ticket lists (list it with `archived=true`) and its running or paused SLA timers are cancelled. Archived tickets are kept and can be restored at any time. Records an audit event and publishes `support.ticket.archived`.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.tickets.archive(ctx, id);
    }

    @Delete(':id')
    @RequirePermission('support.tickets.delete')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Delete a ticket',
        description: [
            'Moves the ticket, archived or not, to the Support trash. It can be restored from the trash until the trash period ends; then it is permanently deleted together with its status history, SLA timers, relations and task links.',
            '',
            'Conversations linked to the ticket are not deleted. The ticket count of a linked incident is updated.',
        ].join('\n'),
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.tickets.remove(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('support.tickets.archive')
    @ApiParam(TICKET_ID)
    @ApiOperation({
        summary: 'Restore an archived ticket',
        description: 'Brings an archived ticket back into the ticket lists and returns it. SLA timers cancelled on archive are not restarted. Records an audit event and publishes `support.ticket.restored`. Tickets in the trash are restored through the trash, not here.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.tickets.restore(ctx, id);
    }
}

const ARCHIVED_QUERY = { name: 'archived', required: false, description: 'Send `true` to include archived entries. Default: only active ones.', schema: { type: 'string', enum: ['true', 'false'] } };

@ApiTags('Support · Ticket setup')
@ApiBearerAuth()
@Controller('support')
@UseGuards(JwtGuard, PermissionsGuard)
export class TicketConfigController {
    constructor(private readonly config: TicketConfigService) { }

    @Get('ticket-statuses')
    @RequireAnyPermission('support.tickets.read', 'support.settings.manage')
    @ApiQuery(ARCHIVED_QUERY)
    @ApiOperation({
        summary: 'List ticket statuses',
        description: [
            'Returns the ticket statuses of the organization in their display order, each with its category, color, customer label, SLA pause flag, allowed transitions and the number of tickets using it.',
            '',
            'The first call creates the six default statuses (New, Open, Waiting on customer, On hold, Resolved, Closed) when the organization has none.',
        ].join('\n'),
    })
    statuses(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.statuses(ctx, archived === 'true');
    }

    @Post('ticket-statuses')
    @RequirePermission('support.settings.manage')
    @ApiOperation({
        summary: 'Create a ticket status',
        description: [
            'Adds a status at the end of the list. The slug is generated from the name and made unique. The `category` decides how the status behaves: `NEW`, `OPEN`, `PENDING_CUSTOMER` and `ON_HOLD` count as open; `RESOLVED` and `CLOSED` count as closed and drive resolution timestamps and CSAT.',
            '',
            'Setting `is_default: true` makes it the status of new tickets and clears the flag on the previous default. Records an audit event and publishes `support.ticket_status.created`.',
        ].join('\n'),
    })
    createStatus(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTicketStatusDto) {
        return this.config.createStatus(ctx, dto);
    }

    @Post('ticket-statuses/reorder')
    @RequirePermission('support.settings.manage')
    @ApiOperation({
        summary: 'Reorder ticket statuses',
        description: 'Sets the display order of statuses to the order of `ids` and returns the active statuses in their new order. Every ID must belong to the organization (`404` `ticket_status_not_found`). Records an audit event.',
    })
    reorderStatuses(@CurrentOrg() ctx: OrgContext, @Body() dto: ReorderDto) {
        return this.config.reorderStatuses(ctx, dto.ids);
    }

    @Patch('ticket-statuses/:id')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the ticket status (UUID).' })
    @ApiOperation({
        summary: 'Update a ticket status',
        description: 'Updates the fields you send. The slug does not change when the name does, so `allowed_transitions` lists that reference it keep working. Setting `is_default: true` clears the flag on every other status. Records an audit event and publishes `support.ticket_status.updated`.',
    })
    updateStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTicketStatusDto) {
        return this.config.updateStatus(ctx, id, dto);
    }

    @Post('ticket-statuses/:id/archive')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the ticket status to archive (UUID).' })
    @ApiOperation({
        summary: 'Archive a ticket status',
        description: [
            'Archives a status so it can no longer be used. Tickets currently in it move to `replacement_status_id`; the response reports how many were moved in `moved`.',
            '',
            '**Errors.** `409` `ticket_status_is_default` for the default status (make another one the default first); `409` `ticket_status_in_use` with `count` when tickets use the status and no replacement was given; `400` `ticket_status_replacement_same` when the replacement is the status itself.',
        ].join('\n'),
    })
    archiveStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveTicketStatusDto) {
        return this.config.archiveStatus(ctx, id, dto);
    }

    @Post('ticket-statuses/:id/restore')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the archived ticket status (UUID).' })
    @ApiOperation({
        summary: 'Restore a ticket status',
        description: 'Makes an archived status available again and returns it. Tickets that were moved to a replacement when it was archived stay where they are. Records an audit event and publishes `support.ticket_status.restored`.',
    })
    restoreStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.restoreStatus(ctx, id);
    }

    @Get('ticket-categories')
    @RequireAnyPermission('support.tickets.read', 'support.settings.manage')
    @ApiQuery(ARCHIVED_QUERY)
    @ApiOperation({
        summary: 'List ticket categories',
        description: 'Returns the ticket categories in their display order, each with its parent category, routing defaults (team, inbox, priority, SLA policy, project), AI hints and the number of tickets in it. Categories can be nested through `parent_category_id`.',
    })
    categories(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.categories(ctx, archived === 'true');
    }

    @Post('ticket-categories')
    @RequirePermission('support.settings.manage')
    @ApiOperation({
        summary: 'Create a ticket category',
        description: [
            'Adds a category at the end of the list; the slug is generated from the name. A ticket created in the category takes its default team, inbox, priority, SLA policy and, when converted to a task, its default project, unless the request sets them.',
            '',
            'Records an audit event and publishes `support.ticket_category.created`. Answers `409` `ticket_category_conflict` when a category with this name exists, and `404` `reference_not_found` for an unknown parent, team, inbox, SLA policy or project.',
        ].join('\n'),
    })
    createCategory(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTicketCategoryDto) {
        return this.config.createCategory(ctx, dto);
    }

    @Patch('ticket-categories/:id')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the ticket category (UUID).' })
    @ApiOperation({
        summary: 'Update a ticket category',
        description: 'Updates the fields you send; send `null` to clear a default. Changes apply to tickets created afterwards. Records an audit event and publishes `support.ticket_category.updated`. Answers `400` `ticket_category_cycle` when the category is set as its own parent and `404` `reference_not_found` for unknown references.',
    })
    updateCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTicketCategoryDto) {
        return this.config.updateCategory(ctx, id, dto);
    }

    @Post('ticket-categories/:id/archive')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the ticket category to archive (UUID).' })
    @ApiOperation({
        summary: 'Archive a ticket category',
        description: 'Archives the category so it can no longer be picked for tickets; tickets already in it keep it. Returns the category. Records an audit event.',
    })
    archiveCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.archiveCategory(ctx, id);
    }

    @Post('ticket-categories/:id/restore')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the archived ticket category (UUID).' })
    @ApiOperation({
        summary: 'Restore a ticket category',
        description: 'Makes an archived category available again and returns it. Records an audit event and publishes `support.ticket_category.restored`.',
    })
    restoreCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.restoreCategory(ctx, id);
    }
}
