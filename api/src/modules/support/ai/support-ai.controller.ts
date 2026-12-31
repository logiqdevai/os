import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { SuggestionQuery, SuggestionQuerySchema, SupportAiService } from './support-ai.service';
import { SupportAiAgentService } from './support-ai-agent.service';
import { CreateWorkItemInput, CreateWorkItemSchema, DraftWorkItemSchema, SupportWorkService } from './support-work.service';
import { z } from 'zod';

class ReviewSuggestionDto {
    @ApiProperty({ description: '`true` when the suggestion was used, `false` when it was ignored.' })
    @IsBoolean()
    accepted: boolean;
}

class AcceptSuggestionDto {
    @ApiProperty({ required: false, description: 'Edited text to use instead of the suggested text. Message suggestions only; when it differs, the suggestion is recorded as corrected.' })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(50000)
    body?: string;

    @ApiProperty({ required: false, enum: ['AGENT', 'INTERNAL_NOTE'], description: 'Message suggestions: `AGENT` sends the text to the customer as a public reply (default); `INTERNAL_NOTE` posts it as a private note.' })
    @IsOptional()
    @IsIn(['AGENT', 'INTERNAL_NOTE'])
    as?: 'AGENT' | 'INTERNAL_NOTE';

    @ApiProperty({ required: false, description: 'Review note stored with the suggestion.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    note?: string;

    @ApiProperty({ required: false, description: 'Ticket and task proposals: fields to change before creating. `task` takes the fields of `POST /tasks` (title, description, team, status, type, priority, assignees, labels, project, due date, estimate…); `ticket` those of `POST /support/tickets` (subject, description, type, priority, category, inbox, assignee, customer, requester, project, team). Fields left out keep the proposed values.', example: { task: { title: 'Export fails for large invoices', priority: 'HIGH', assignee_ids: ['5b1c2d3e-0000-4000-8000-000000000001'] } } })
    @IsOptional()
    @IsObject()
    work?: Record<string, unknown>;
}

class RejectSuggestionDto {
    @ApiProperty({ required: false, description: 'Why the suggestion was rejected; stored with it.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    note?: string;
}

@ApiTags('Support · AI')
@ApiBearerAuth()
@Controller('support/ai')
@UseGuards(JwtGuard, PermissionsGuard)
export class SupportAiController {
    constructor(
        private readonly ai: SupportAiService,
        private readonly agent: SupportAiAgentService,
        private readonly work: SupportWorkService,
    ) { }

    @Post('conversations/:id/work-items/draft')
    @RequirePermission('support.ai.use')
    @ApiParam({ name: 'id', description: 'ID of the support conversation (UUID).' })
    @ApiOperation({
        summary: 'Draft a work item from a message',
        description: [
            'Uses the organization AI connection to draft a ticket or task from one message of the conversation, reading up to 12 messages before it and 6 after it (internal notes included). Nothing is created: the response holds a proposed `title`, `description`, `priority` and `ticket_type`, plus the default `project` (from the inbox) and `team` to start from. Pass the result to the create endpoint.',
            '',
            'Also needs `support.tickets.create` for a ticket or `tasks.tasks.create` for a task (`403` `permission_denied`). Without an AI connection the draft falls back to the message text, with `ai.available: false`. Records an audit event. Answers `404` `message_not_found` when the message is not in the conversation or is a system message.',
        ].join('\n'),
    })
    draftWorkItem(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(DraftWorkItemSchema)) dto: z.infer<typeof DraftWorkItemSchema>) {
        return this.work.draft(ctx, id, dto);
    }

    @Post('conversations/:id/work-items')
    @RequireAnyPermission('support.tickets.create', 'tasks.tasks.create')
    @ApiParam({ name: 'id', description: 'ID of the support conversation (UUID).' })
    @ApiOperation({
        summary: 'Create a work item from a message',
        description: [
            'Creates a ticket or a task from a message of the conversation and returns its `id`, `reference` and `title`. A ticket needs `support.tickets.create`, a task `tasks.tasks.create` (`403` `permission_denied`).',
            '',
            '- **Ticket** (`ticket`, the fields of `POST /support/tickets`): created like any ticket, with this conversation as its primary thread, SLA timers and numbering.',
            '- **Task** (`task`, the fields of `POST /tasks`: team, status, type, priority, assignees, labels, due date, estimate…): created like any task and linked to the conversation; its description ends with a link back to it.',
            '',
            'The project defaults to the inbox project; the team to the work detection task team (tasks) or the conversation team. Send `null` to leave either empty. A system message in the conversation records what was created, and an audit event keeps the source message. Answers `400` `work_fields_missing` without the `task` / `ticket` object for `kind`, `404` `message_not_found`, and the same errors as creating a task or ticket directly.',
        ].join('\n'),
    })
    createWorkItem(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(CreateWorkItemSchema)) dto: CreateWorkItemInput) {
        return this.work.createWorkItem(ctx, id, dto);
    }

    @Get('conversations/:id/tasks')
    @RequirePermission('support.conversations.read')
    @ApiParam({ name: 'id', description: 'ID of the support conversation (UUID).' })
    @ApiOperation({
        summary: 'List tasks created from a conversation',
        description: 'Returns the tasks linked to the conversation, oldest first, each with its `identifier`, title, priority, status and `done` (completed or cancelled).',
    })
    conversationTasks(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.work.conversationTasks(ctx, id);
    }

    @Get('conversations/:id/sessions')
    @RequirePermission('support.conversations.read')
    @ApiParam({ name: 'id', description: 'ID of the support conversation (UUID).' })
    @ApiOperation({
        summary: 'List AI sessions of a conversation',
        description: 'Returns up to 20 AI auto-answer sessions of the conversation, newest first. Each session shows its status (`ACTIVE`, `RESOLVED_BY_AI`, `HANDED_OVER`, `ABANDONED`, `FAILED`), number of turns, cited articles, token usage and, when the AI handed over to a person, a readable `handover_label`.',
    })
    sessions(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.agent.sessions(ctx, id);
    }

    @Post('conversations/:id/take-over')
    @RequirePermission('support.conversations.reply')
    @ApiParam({ name: 'id', description: 'ID of the support conversation (UUID).' })
    @ApiOperation({
        summary: 'Take over a conversation from the AI',
        description: 'Ends the active AI auto-answer session of the conversation so a person handles it from now on. The customer is not messaged. Returns `ended: true` when a session was ended and `ended: false` when none was active. Needs `support.conversations.reply`.',
    })
    takeOver(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.agent.takeOver(ctx, id);
    }

    @Get('status')
    @RequireAnyPermission('support.ai.use', 'support.ai.configure', 'support.conversations.read')
    @ApiOperation({
        summary: 'Get AI status',
        description: 'Returns whether the organization has connected an AI provider (`configured`), whether the AI agent is enabled in the support settings, whether AI replies need approval, and the number of pending suggestions you can see.',
    })
    status(@CurrentOrg() ctx: OrgContext) {
        return this.ai.status(ctx);
    }

    @Post('conversations/:id/suggest-reply')
    @RequirePermission('support.ai.use')
    @ApiParam({ name: 'id', description: 'ID of the support conversation (UUID).' })
    @ApiOperation({
        summary: 'Suggest a reply',
        description: [
            'Drafts the next reply to the customer with the organization AI connection, using the last 12 messages and matching published knowledge base articles (general ones and those of the inbox project). The draft is stored as a `REPLY` suggestion in the review queue for 7 days; accept it to send it.',
            '',
            'The response holds the suggestion and the matched `articles`. Without an AI connection it returns `available: false` with the article matches only, never an error. Records an audit event with token usage and publishes `support.ai.suggestion_created`.',
        ].join('\n'),
    })
    suggestReply(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.ai.suggestReply(ctx, id);
    }

    @Post('conversations/:id/summarize')
    @RequirePermission('support.ai.use')
    @ApiParam({ name: 'id', description: 'ID of the support conversation (UUID).' })
    @ApiOperation({
        summary: 'Summarize a conversation',
        description: 'Writes a short bullet-point summary of the last 40 messages (problem, what was tried, current state, next step) with the organization AI connection, saves it on the conversation and returns it. Without an AI connection it returns `available: false` and the previous summary. Records an audit event and publishes `support.conversation.summarized`.',
    })
    summarize(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.ai.summarize(ctx, id);
    }

    @Get('suggestions')
    @RequirePermission('support.ai.use')
    @ApiOperation({
        summary: 'List AI suggestions',
        description: [
            'Returns the AI suggestion review queue: replies, summaries, classifications, ticket and task proposals and other AI output waiting for a person. Only suggestions on conversations and tickets within your support visibility scope are listed.',
            '',
            'Defaults to `status=PENDING`, oldest first; other statuses are listed newest first. Filter by `kind`, `conversation_id` or `ticket_id`. Each row includes the conversation, ticket, reviewer and `confidence` (0 to 1, or `null`).',
        ].join('\n'),
    })
    suggestions(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SuggestionQuerySchema)) q: SuggestionQuery) {
        return this.ai.list(ctx, q);
    }

    @Post('suggestions/:id/accept')
    @RequirePermission('support.ai.use')
    @ApiParam({ name: 'id', description: 'ID of the AI suggestion (UUID).' })
    @ApiOperation({
        summary: 'Accept an AI suggestion',
        description: [
            'Applies a pending suggestion and marks it `ACCEPTED`. What happens depends on its kind:',
            '',
            '- Replies, rewrites, translations, follow-up questions and troubleshooting steps are posted on the conversation, as a public reply by default or as an internal note with `as: INTERNAL_NOTE`. Needs `support.conversations.reply`.',
            '- Summaries are saved on the conversation.',
            '- Ticket and task proposals create the work item, with your changes in `work`; the response includes `created`.',
            '- Other kinds are only recorded as accepted.',
            '',
            'An edited `body` or `work` marks the suggestion as corrected for accuracy reporting. Records an audit event and publishes `support.ai.suggestion_accepted`. **Errors.** `404` `ai_suggestion_not_found`; `409` `ai_suggestion_reviewed` when it was already reviewed; `409` `ai_suggestion_not_applicable` when there is nothing to post or create.',
        ].join('\n'),
    })
    accept(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AcceptSuggestionDto) {
        return this.ai.accept(ctx, id, dto);
    }

    @Post('suggestions/:id/reject')
    @RequirePermission('support.ai.use')
    @ApiParam({ name: 'id', description: 'ID of the AI suggestion (UUID).' })
    @ApiOperation({
        summary: 'Reject an AI suggestion',
        description: 'Marks a pending suggestion `REJECTED`, with an optional note, and returns it. Nothing is posted or created. Records an audit event and publishes `support.ai.suggestion_rejected`. Answers `404` `ai_suggestion_not_found` and `409` `ai_suggestion_reviewed`.',
    })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectSuggestionDto) {
        return this.ai.reject(ctx, id, dto.note);
    }

    @Post('suggestions/:id/review')
    @RequirePermission('support.ai.use')
    @ApiParam({ name: 'id', description: 'ID of the AI suggestion (UUID).' })
    @ApiOperation({
        summary: 'Record feedback on an inline suggestion',
        description: 'Records whether a suggestion shown inline while writing was used, marking it `ACCEPTED` or `REJECTED` for accuracy reporting without posting anything. Returns `success: false` when the suggestion is not found or no longer pending. Records an audit event.',
    })
    review(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewSuggestionDto) {
        return this.ai.review(ctx, id, dto.accepted);
    }
}
