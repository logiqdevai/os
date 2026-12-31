import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { InboxesService } from './inboxes.service';
import { ChannelAiConfig, ChannelAiConfigSchema, OfficeHoursConfig, OfficeHoursSchema, PageRules, PageRulesSchema, WorkDetectionConfig, WorkDetectionSchema } from '../common/channel-config.utils';
import { CreateChannelDto, CreateInboxDto, UpdateAgentProfileDto, UpdateChannelDto, UpdateInboxDto } from './dto/inbox.dto';

const INBOX_ID = { name: 'id', description: 'ID of the support inbox (UUID).' };
const CHANNEL_ID = { name: 'id', description: 'ID of the support channel (UUID).' };

@ApiTags('Support · Inboxes & channels')
@ApiBearerAuth()
@Controller('support')
@UseGuards(JwtGuard, PermissionsGuard)
export class InboxesController {
    constructor(private readonly inboxes: InboxesService) { }

    @Get('inboxes')
    @RequireAnyPermission('support.inboxes.read', 'support.inboxes.manage', 'support.conversations.read', 'support.tickets.read')
    @ApiQuery({ name: 'archived', required: false, description: 'Send `true` to include archived inboxes. Default: only active inboxes.', schema: { type: 'string', enum: ['true', 'false'] } })
    @ApiOperation({
        summary: 'List inboxes',
        description: [
            'Returns the support inboxes of the organization, the default inbox first, then by name. Each inbox includes its team, branch, default assignee, project (with client company), a summary of its channels and counts of open or pending conversations and unresolved tickets.',
            '',
            'The first call creates a default `Support` inbox when the organization has none.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.inboxes.findAll(ctx, archived === 'true');
    }

    @Get('inboxes/:id')
    @RequireAnyPermission('support.inboxes.read', 'support.inboxes.manage')
    @ApiParam(INBOX_ID)
    @ApiOperation({
        summary: 'Get an inbox',
        description: 'Returns one inbox, archived or not, with its team, branch, default assignee, project and all its channels. Answers `404` `inbox_not_found` when it does not exist.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.findOne(ctx, id);
    }

    @Post('inboxes')
    @RequirePermission('support.inboxes.manage')
    @ApiOperation({
        summary: 'Create an inbox',
        description: [
            'Creates a shared inbox that groups channels and their conversations and tickets. The slug is generated from the name. Use the inbox defaults to route work: new tickets in the inbox take its team, branch, default assignee, SLA policy and project unless the request sets them.',
            '',
            'Records an audit event and publishes `support.inbox.created`. Answers `404` `reference_not_found` for an unknown team, branch, member, SLA policy or project.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateInboxDto) {
        return this.inboxes.create(ctx, dto);
    }

    @Patch('inboxes/:id')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(INBOX_ID)
    @ApiOperation({
        summary: 'Update an inbox',
        description: 'Updates the fields you send; send `null` to clear an optional default. The slug does not change. Changes apply to conversations and tickets created afterwards. Records an audit event and publishes `support.inbox.updated`. Answers `404` `reference_not_found` for unknown references.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateInboxDto) {
        return this.inboxes.update(ctx, id, dto);
    }

    @Post('inboxes/:id/archive')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(INBOX_ID)
    @ApiOperation({
        summary: 'Archive an inbox',
        description: 'Archives the inbox and turns off all its channels, so they stop receiving messages. Existing conversations and tickets are kept. Records an audit event and publishes `support.inbox.archived`. Answers `409` `inbox_is_default` for the default inbox.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.archive(ctx, id);
    }

    @Post('inboxes/:id/restore')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(INBOX_ID)
    @ApiOperation({
        summary: 'Restore an inbox',
        description: 'Brings an archived inbox back. Its channels stay turned off until you switch them on again with `is_active: true`. Records an audit event and publishes `support.inbox.restored`.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.restore(ctx, id);
    }

    @Get('channels')
    @RequireAnyPermission('support.inboxes.read', 'support.inboxes.manage')
    @ApiOperation({
        summary: 'List channels',
        description: 'Returns every connected channel (email, widget, live chat, portal, form, API, phone), sorted by type and name, with its inbox and conversation count. Encrypted secrets are never returned; `has_inbound_secret` and `has_identity_secret` tell whether they are set.',
    })
    channels(@CurrentOrg() ctx: OrgContext) {
        return this.inboxes.channels(ctx);
    }

    @Get('channels/:id')
    @RequireAnyPermission('support.inboxes.read', 'support.inboxes.manage')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Get a channel',
        description: 'Returns one channel with its inbox, configuration, widget key and verification state. Secrets are replaced by `has_inbound_secret`, `has_identity_secret` and `identity_secret_set_at`. Answers `404` `channel_not_found`.',
    })
    channel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.channelView(ctx, id);
    }

    @Post('channels')
    @RequirePermission('support.inboxes.manage')
    @ApiOperation({
        summary: 'Create a channel',
        description: [
            'Connects a channel to an inbox. Each type has its own fields:',
            '',
            '- `EMAIL` needs `email_address`; it stays unverified until an email arrives or it is verified.',
            '- `WIDGET` and `LIVE_CHAT` get a generated widget embed key and accept `allowed_origins`.',
            '- `FORM` needs `form_id` and the `docs.forms.read` permission.',
            '- `PHONE` accepts `phone_number`.',
            '- `PORTAL` also needs `portal.settings.manage`.',
            '',
            'Channels other than email are verified at once. AI, office hours, page rules and work detection start with their defaults and are set through their own endpoints. Records an audit event and publishes `support.channel.created`.',
            '',
            '**Errors.** `400` `channel_email_required`, `channel_form_required`, `channel_form_unsupported`, `channel_phone_unsupported` or `channel_origins_unsupported` when a field does not fit the type; `404` `form_not_found`; `409` `channel_email_taken` when the address is already connected; `403` `permission_denied` for missing extra permissions.',
        ].join('\n'),
    })
    createChannel(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateChannelDto) {
        return this.inboxes.createChannel(ctx, dto);
    }

    @Patch('channels/:id')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Update a channel',
        description: [
            'Updates the fields you send. The channel `type` cannot change, and fields that do not fit the type are refused with the same `400` codes as on create.',
            '',
            '`config` replaces the free-form widget settings, but the keys managed by dedicated endpoints (`ai`, `office_hours`, `page_rules`, `work_detection` and the secrets) are always kept. Changing the address of an email channel marks it unverified again. Set `is_active: false` to stop a channel without deleting it.',
            '',
            'Records an audit event and publishes `support.channel.updated`. Answers `409` `channel_email_taken` when the address is already connected.',
        ].join('\n'),
    })
    updateChannel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateChannelDto) {
        return this.inboxes.updateChannel(ctx, id, dto);
    }

    @Get('channels/:id/automation')
    @RequireAnyPermission('support.inboxes.read', 'support.inboxes.manage', 'support.ai.configure')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Get channel automation settings',
        description: [
            'Returns the effective automation settings of a channel, with defaults filled in:',
            '',
            '- `ai`: AI auto-answer mode, confidence threshold, turn limit and handover phrases',
            '- `office_hours` and `office_hours_status`: the configured hours and whether the channel is open right now, with `next_open_at` when closed',
            '- `work_detection`: whether the AI proposes or creates tickets and tasks from incoming messages',
            '- `work_detection_ai`: which AI does the detection (`TYPESAFE`, `TEXT_AI` or `null` when none is connected), whether drafts are available, and the task team',
        ].join('\n'),
    })
    automation(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.channelAutomation(ctx, id);
    }

    @Put('channels/:id/ai-agent')
    @RequirePermission('support.ai.configure')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Configure the AI agent of a channel',
        description: [
            'Replaces the AI auto-answer settings of the channel and returns the automation settings. `mode` is `OFF`, `SUGGEST` (the AI drafts a reply for an agent to review) or `AUTO_REPLY` (the AI answers the customer when its answer is grounded and its confidence reaches `min_confidence`; otherwise the draft goes to an agent). After `max_turns` AI answers in one session, or when the customer uses a handover phrase, the conversation goes to a person.',
            '',
            'Only chat, widget, email and portal channels support the AI agent: other types answer `400` `channel_ai_unsupported` unless `mode` is `OFF`. Records an audit event and publishes `support.channel.ai_agent_updated`.',
        ].join('\n'),
    })
    setAiAgent(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(ChannelAiConfigSchema)) dto: ChannelAiConfig) {
        return this.inboxes.setAiAgent(ctx, id, dto);
    }

    @Put('channels/:id/work-detection')
    @RequirePermission('support.ai.configure')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Configure work detection on a channel',
        description: [
            'Replaces the settings that let the AI spot incoming customer messages that should become a ticket or a task, and returns the automation settings.',
            '',
            '- `OFF`: nothing is detected automatically; tickets and tasks are created by hand.',
            '- `SUGGEST`: the AI proposes a ticket or task and a person accepts, edits or rejects it.',
            '- `AUTO`: the AI creates it directly. It still only proposes a task when the support settings require approval for AI-created tasks (`ai_require_task_approval`), and proposes anything whose confidence is below `ai_auto_classify_threshold`.',
            '',
            '`kinds` limits what may be proposed, `min_confidence` sets the threshold and `task_team_id` gives created tasks their team. Records an audit event and publishes `support.channel.work_detection_updated`. Answers `404` `team_not_found` for an unknown team.',
        ].join('\n'),
    })
    setWorkDetection(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(WorkDetectionSchema)) dto: WorkDetectionConfig) {
        return this.inboxes.setWorkDetection(ctx, id, dto);
    }

    @Put('channels/:id/office-hours')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Set office hours of a channel',
        description: [
            'Replaces the office hours of a widget or live chat channel and returns the automation settings with the live open or closed state. Outside office hours, visitors see `offline_message` and a form to leave their email for a reply instead of the live chat.',
            '',
            'With `use_organization_hours: true` the organization business hours, working days and time zone apply; otherwise `days` and `timezone` define them, and a missing day is closed. Records an audit event and publishes `support.channel.office_hours_updated`. Other channel types answer `400` `channel_no_widget`.',
        ].join('\n'),
    })
    setOfficeHours(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(OfficeHoursSchema)) dto: OfficeHoursConfig) {
        return this.inboxes.setOfficeHours(ctx, id, dto);
    }

    @Post('channels/:id/verify')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Verify a channel',
        description: 'Marks the channel as verified and returns it. Use it to confirm an email channel by hand once forwarding is set up; email channels are also verified automatically when the first email arrives. Records an audit event noting whether an inbound message had been seen.',
    })
    verify(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.verifyChannel(ctx, id);
    }

    @Delete('channels/:id')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Delete a channel',
        description: [
            'Permanently removes the channel. This cannot be undone. Its conversations stay in their inbox without the channel, and the response reports how many in `conversations_kept`. A widget snippet or email forwarding that still points at the channel stops working at once.',
            '',
            'To pause a channel instead, update it with `is_active: false`. Records an audit event and publishes `support.channel.deleted`.',
        ].join('\n'),
    })
    deleteChannel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.deleteChannel(ctx, id);
    }

    @Put('channels/:id/page-rules')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Set widget page rules',
        description: [
            'Replaces the rules that decide on which pages of your site the widget shows, and returns the channel. `mode` is `all` (every page), `only` (only the listed paths) or `except` (every page but the listed paths).',
            '',
            'Paths match the page path; `*` matches anything and `#/…` matches hash routes. The widget re-checks the rules on every page change, and the embed script can still show or hide it explicitly. Records an audit event. Channels other than widget and live chat answer `400` `channel_no_widget`.',
        ].join('\n'),
    })
    setPageRules(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(PageRulesSchema)) dto: PageRules) {
        return this.inboxes.setPageRules(ctx, id, dto);
    }

    @Post('channels/:id/identity-secret')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Create a widget identity secret',
        description: [
            'Creates a new identity verification secret for a widget or live chat channel, replacing any previous one. The response contains the channel and `secret`; the secret is shown only once and stored encrypted.',
            '',
            'Your server signs the ID of the logged-in user with it: `user_hash` = hex HMAC-SHA256(secret, user_id), passed to the widget when identifying the user. From then on, identities without a valid hash are refused. Records an audit event. Other channel types answer `400` `channel_no_widget`.',
        ].join('\n'),
    })
    createIdentitySecret(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.createIdentitySecret(ctx, id);
    }

    @Delete('channels/:id/identity-secret')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Remove the widget identity secret',
        description: 'Turns identity verification off for the channel and returns it. The widget accepts identities without a hash again, and those users show as unverified. Records an audit event.',
    })
    removeIdentitySecret(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.removeIdentitySecret(ctx, id);
    }

    @Post('channels/:id/rotate-widget-key')
    @RequirePermission('support.inboxes.manage')
    @ApiParam(CHANNEL_ID)
    @ApiOperation({
        summary: 'Rotate the widget key',
        description: 'Generates a new embed key for a widget or live chat channel and returns the channel. The old key stops working immediately, so update the embed snippet on your site. Records an audit event. Other channel types answer `400` `channel_no_widget`.',
    })
    rotate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.inboxes.rotateWidgetKey(ctx, id);
    }

    @Get('agents')
    @RequireAnyPermission('support.conversations.read', 'support.tickets.read', 'support.inboxes.read')
    @ApiQuery({ name: 'search', required: false, description: 'Filters members by display name, first name, last name or email (case-insensitive).', schema: { type: 'string' } })
    @ApiOperation({
        summary: 'List support agents',
        description: 'Returns up to 200 active members of the organization, in the order they joined, for assignee pickers and routing. Each member includes `profile` (availability, capacity, skills and languages, or `null` when never set) and `open_conversations`, the number of open or pending conversations assigned to them.',
    })
    agents(@CurrentOrg() ctx: OrgContext, @Query('search') search?: string) {
        return this.inboxes.agents(ctx, search);
    }

    @Patch('agents/:membershipId')
    @RequireAnyPermission('support.conversations.read', 'support.tickets.read', 'support.inboxes.manage')
    @ApiParam({ name: 'membershipId', description: 'Membership ID of the agent (UUID).' })
    @ApiOperation({
        summary: 'Update an agent profile',
        description: 'Creates or updates the support routing profile of a member: availability, maximum open conversations, skills and languages. You can always edit your own profile; editing another member needs `support.inboxes.manage` (`403` `permission_denied`). Records an audit event. Answers `404` `membership_not_found` for an unknown member.',
    })
    updateAgent(@CurrentOrg() ctx: OrgContext, @Param('membershipId', ParseUUIDPipe) membershipId: string, @Body() dto: UpdateAgentProfileDto) {
        return this.inboxes.updateAgentProfile(ctx, membershipId, dto);
    }
}
