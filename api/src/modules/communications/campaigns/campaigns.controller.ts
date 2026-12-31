import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { CampaignsService } from './campaigns.service';
import { CampaignVariantsService } from './campaign-variants.service';
import {
    CampaignDecisionDto, CampaignQuery, CampaignQuerySchema, CampaignRecipientQuery, CampaignRecipientQuerySchema, CreateCampaignDto, ScheduleCampaignDto,
    SetAudienceDto, SetVariantsInput, SetVariantsSchema, SubmitCampaignDto, TestSendDto, UpdateCampaignDto,
} from './dto/campaign.dto';

const CAMPAIGN_ID = { name: 'id', description: 'ID of the campaign (UUID).' };
const NOT_FOUND = 'Answers `404` `campaign_not_found` when the campaign does not exist or is outside your branch scope.';

@ApiTags('Communications · Campaigns')
@ApiBearerAuth()
@Controller('communications/campaigns')
@UseGuards(JwtGuard, PermissionsGuard)
export class CampaignsController {
    constructor(
        private readonly campaigns: CampaignsService,
        private readonly variantsService: CampaignVariantsService,
    ) { }

    @Get()
    @RequirePermission('communications.campaigns.read')
    @ApiOperation({
        summary: 'List campaigns',
        description: [
            'Returns a page of campaigns, most recently updated first, each with its owner and template.',
            '',
            '**Filters.** `status` takes one or more statuses separated by commas (e.g. `SENDING,SCHEDULED`); `channel` and `owner_membership_id` narrow further; `search` matches the name or subject. Archived campaigns are hidden unless you pass `archived=true`, which returns only archived ones. Sort with `order_by` set to `name`, `created_at`, `updated_at`, `scheduled_at`, `started_at` or `sent_count`.',
            '',
            '**Visibility.** With `communications.campaigns.read` at organization scope you see every campaign. At branch scope you see campaigns of your branches, campaigns without a branch, and campaigns you own or created.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CampaignQuerySchema)) query: CampaignQuery) {
        return this.campaigns.findAll(ctx, query);
    }

    @Get(':id')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.read')
    @ApiOperation({
        summary: 'Get a campaign',
        description: [
            'Returns one campaign with everything needed to review or send it: content, sender identity, template and template version, branch, topic, owner and approver, audiences (with list member counts and segment counts), approval requests, A/B variants, the 10 most recent runs and the last `preflight` result.',
            '',
            '`approval_required` tells whether the organization policy requires an approval for this campaign, based on its current `audience_count`. ' + NOT_FOUND,
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.findOne(ctx, id);
    }

    @Get(':id/stats')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.read')
    @ApiOperation({
        summary: 'Get campaign statistics',
        description: [
            'Returns delivery and engagement results of a campaign:',
            '',
            '- `counters`: audience, excluded, sent, delivered, opened, clicked, replied, bounced, failed, complained and unsubscribed.',
            '- `rates`: delivery, open, click, click-to-open, bounce and unsubscribe rates as percentages with one decimal. Open, click and unsubscribe rates use delivered messages as the base (sent when nothing was delivered yet).',
            '- `series`: event counts over time, bucketed by hour when the campaign activity spans less than 3 days and by day otherwise (`granularity` says which). Each bucket has `t` (ISO timestamp) and counts per event type.',
            '- `links`: the 20 most clicked tracked links with total and unique clicks.',
            '- `recipients_by_status`: number of recipients per delivery status.',
            '',
            'Test sends are never counted. ' + NOT_FOUND,
        ].join('\n'),
    })
    stats(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.stats(ctx, id);
    }

    @Get(':id/recipients')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.read')
    @ApiOperation({
        summary: 'List campaign recipients',
        description: 'Returns a page of the recipients the campaign resolved when it started sending, in the order they were added, each with its delivery `status`, exclusion reason when excluded, and the message (sent, delivered, first opened and first clicked times, open and click counts, failure reason). Filter by `status` with one or more recipient statuses separated by commas (unknown values are ignored); `search` matches the address or name. Recipients exist only after the campaign starts; use the audience dry run before that.',
    })
    recipients(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(CampaignRecipientQuerySchema)) query: CampaignRecipientQuery) {
        return this.campaigns.recipients(ctx, id, query);
    }

    @Get(':id/variants')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.read')
    @ApiOperation({
        summary: 'List A/B variants of a campaign',
        description: [
            'Returns the A/B test settings and variants of a campaign: `ab_test_enabled`, `ab_metric`, `ab_test_percent`, `ab_wait_hours`, `ab_winner_selected_at`, `winner_decides_at` (when the winner is picked automatically, `null` once picked or before sending starts) and `holdout_count` (recipients waiting for the winner).',
            '',
            'Each variant has its label (`A` to `E`), content, `share_percent`, `is_winner`, live `sent_count`, `delivered_count`, `opened_count` and `clicked_count`, and `open_rate` and `click_rate` as percentages of sent messages.',
        ].join('\n'),
    })
    variants(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.variantsService.list(ctx, id);
    }

    @Put(':id/variants')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.update')
    @ApiOperation({
        summary: 'Replace the A/B variants of a campaign',
        description: [
            'Replaces all A/B variants of a campaign with the list you send. Send 2 to 5 variants to turn the test on, or an empty list to turn it off; a single variant answers `400` `variants_too_few`.',
            '',
            'Variants are labelled `A`, `B`, `C` … in order. Fields you leave empty fall back to the campaign content. `share_percent` values are kept (scaled down when they add up to more than 100) and variants without one split the rest equally. When the test is turned on, missing settings default to `ab_metric` `OPEN`, `ab_test_percent` 20 and `ab_wait_hours` 4.',
            '',
            'Only possible before the campaign is scheduled (`409` `campaign_not_editable` otherwise). A reviewed campaign goes back to `DRAFT` and needs a new approval. Records an audit event. Returns the variants as the list endpoint does.',
        ].join('\n'),
    })
    setVariants(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(SetVariantsSchema)) dto: SetVariantsInput) {
        return this.variantsService.replace(ctx, id, dto);
    }

    @Post(':id/variants/:variantId/winner')
    @ApiParam(CAMPAIGN_ID)
    @ApiParam({ name: 'variantId', description: 'ID of the variant to declare the winner (UUID).' })
    @RequirePermission('communications.campaigns.send')
    @ApiOperation({
        summary: 'Pick the A/B test winner',
        description: [
            'Declares a variant the winner before the test window ends. The winner is then sent to the rest of the audience (the holdout group) right away; a paused campaign sends it when resumed.',
            '',
            'Errors: `400` `ab_not_enabled` when the campaign has no A/B test; `409` `ab_not_started` unless the campaign is sending or paused; `409` `ab_winner_selected` when a winner was already picked; `404` `variant_not_found` for a variant of another campaign. Records a sensitive audit event and emits `communications.campaign.ab_winner_selected`. Returns the variants.',
        ].join('\n'),
    })
    chooseWinner(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('variantId', ParseUUIDPipe) variantId: string) {
        return this.variantsService.chooseWinner(ctx, id, variantId);
    }

    @Post()
    @RequirePermission('communications.campaigns.create')
    @ApiOperation({
        summary: 'Create a campaign',
        description: [
            'Creates a campaign in `DRAFT`, owned by you. Nothing is sent until you schedule it.',
            '',
            '**Content.** Write `subject`, `preheader`, `body_html` and `body_text` directly, or pass `template_id` without a body to copy the published version of a template (and its default sender). The copy is a snapshot: later template edits do not change the campaign. When only `body_html` is given, `body_text` is generated from it. Use `{{variables}}` such as `{{first_name}}` for personalization.',
            '',
            '**Audience.** Pass `audiences` with lists and segments to include or exclude, or set them later with the audience endpoint. Consent (`require_consent`, default on), suppressions and the optional `topic_id` are applied when the audience is resolved.',
            '',
            '**Errors.** `404` for an unknown template, branch, topic, sender identity or audience source (`audience_source_not_found`); `400` `template_channel_mismatch`, `template_not_published`, `sender_channel_mismatch`, `recurrence_invalid`, `timezone_invalid` or `audience_invalid` (each audience entry needs exactly one of `list_id` or `segment_id`).',
            '',
            'Records an audit event and emits `communications.campaign.created`. Returns the campaign as the get endpoint does.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateCampaignDto) {
        return this.campaigns.create(ctx, dto);
    }

    @Patch(':id')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.update')
    @ApiOperation({
        summary: 'Update a campaign',
        description: [
            'Changes a campaign that has not been scheduled yet (`DRAFT`, `PENDING_APPROVAL` or `APPROVED`); other statuses answer `409` `campaign_not_editable`. Send only the fields to change. The channel cannot change (`400` `campaign_channel_locked`).',
            '',
            "Changing the content, sender, template, topic, A/B or repeat settings, or the audience of a campaign that is waiting for approval or approved sends it back to `DRAFT`: the approval is cleared and pending approval requests are removed. Setting a new `template_id` without a body copies that template's published version.",
            '',
            'A/B tests cannot be combined with `recurrence_rule` (`400` `ab_recurring`). Other errors match the create endpoint. Records an audit event and emits `communications.campaign.updated`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCampaignDto) {
        return this.campaigns.update(ctx, id, dto);
    }

    @Put(':id/audience')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.update')
    @ApiOperation({
        summary: 'Replace the audience of a campaign',
        description: [
            'Replaces the campaign audience with the entries you send (up to 50). Each entry has exactly one of `list_id` or `segment_id` and a `mode`: `INCLUDE` (default) adds its people, `EXCLUDE` removes them from the included ones. Duplicate sources are kept once.',
            '',
            'Same rules as updating a campaign: only before scheduling, and a reviewed campaign goes back to `DRAFT`. Errors: `404` `audience_source_not_found`, `400` `audience_invalid`, `409` `campaign_not_editable`.',
        ].join('\n'),
    })
    setAudience(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetAudienceDto) {
        return this.campaigns.setAudience(ctx, id, dto.audiences);
    }

    @Post(':id/audience/resolve')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.read')
    @ApiOperation({
        summary: 'Resolve the audience of a campaign',
        description: [
            'Dry run of the audience: works out who would receive the campaign right now without sending anything. Lists and segments are combined, exclusions applied and duplicates removed.',
            '',
            'Returns `counts` (`total`, `included`, `excluded` and `by_reason`), a `sample` of up to 20 included recipients and an `excluded_sample` of up to 50 excluded ones with their `reason`: `invalid_address`, `suppressed`, `no_consent`, `excluded_by_audience`, `duplicate` or `topic_unsubscribed`. For campaigns not yet scheduled, the counts are saved as `audience_count` and `excluded_count`.',
        ].join('\n'),
    })
    resolveAudience(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.resolveAudience(ctx, id);
    }

    @Post(':id/preflight')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.read')
    @ApiOperation({
        summary: 'Run pre-send checks on a campaign',
        description: [
            'Checks whether the campaign is ready to send and returns the problems found. The same checks run when you schedule; errors block scheduling.',
            '',
            'Each issue in `issues` has a `kind`, a `severity` (`error`, `warning` or `info`) and a readable `message`. Checks cover the audience (at least one included source, nobody left after exclusions, skipped contacts), content (subject, body, unsubscribe footer, `http` links, subject length, SMS segment count), A/B variants, unknown `{{variables}}`, provider connection, a verified sender identity and the approval policy.',
            '',
            'The response also has `ok` (no errors), `approval_required`, the audience `counts` and `checked_at`. The result is saved on the campaign as `preflight`.',
        ].join('\n'),
    })
    preflight(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.preflight(ctx, id);
    }

    @Post(':id/test')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.update')
    @ApiOperation({
        summary: 'Send a test of a campaign',
        description: [
            'Sends test copies of the campaign to up to 5 addresses (emails, or E.164 numbers for SMS) so you can check it in a real inbox. Variables are filled with sample values, email subjects are prefixed with `[Test]` and tracking is off. A/B variants are not used; the main campaign content is sent.',
            '',
            'Messages are sent right away. The response has `results`, one per address, with the `status` (`INVALID` for an address that could not be parsed), a failure `reason` when sending failed and the `message_id`. Test sends are flagged as tests, never count in analytics and never change the campaign status. Answers `400` `campaign_no_content` when the campaign has no content. Records an audit event.',
        ].join('\n'),
    })
    testSend(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TestSendDto) {
        return this.campaigns.testSend(ctx, id, dto.addresses);
    }

    @Post(':id/submit')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.update')
    @ApiOperation({
        summary: 'Submit a campaign for approval',
        description: [
            'Moves a `DRAFT` campaign to `PENDING_APPROVAL`. Use it when the organization requires approval before sending (see `approval_required` on the campaign).',
            '',
            'Optionally name up to 10 `approver_membership_ids` (active members only; others are ignored) and add a `comment`. Anyone holding `communications.campaigns.approve` can decide, whether named or not. Answers `409` `campaign_not_draft` for any other status. Records an audit event and emits `communications.campaign.approval_requested`.',
        ].join('\n'),
    })
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitCampaignDto) {
        return this.campaigns.submit(ctx, id, dto);
    }

    @Post(':id/approve')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.approve')
    @ApiOperation({
        summary: 'Approve a campaign',
        description: 'Approves a campaign that is `PENDING_APPROVAL`, moving it to `APPROVED` so it can be scheduled. Your decision and optional `comment` are recorded on your approval request, or as a new approval when you were not asked. One approval is enough. Answers `409` `campaign_not_pending` for other statuses and `400` `approval_member_required` when called without a member identity (for example with a service account). Records a sensitive audit event and emits `communications.campaign.approved`.',
    })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CampaignDecisionDto) {
        return this.campaigns.decide(ctx, id, true, dto.comment);
    }

    @Post(':id/reject')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.approve')
    @ApiOperation({
        summary: 'Reject a campaign',
        description: 'Rejects a campaign that is `PENDING_APPROVAL` and sends it back to `DRAFT` so the owner can make changes and submit it again. Explain what to change in `comment`. Errors match the approve endpoint. Records a sensitive audit event and emits `communications.campaign.rejected`.',
    })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CampaignDecisionDto) {
        return this.campaigns.decide(ctx, id, false, dto.comment);
    }

    @Post(':id/schedule')
    @ApiParam(CAMPAIGN_ID)
    @RequirePermission('communications.campaigns.send')
    @ApiOperation({
        summary: 'Schedule or send a campaign',
        description: [
            'Schedules the campaign for `scheduled_at`, or starts sending now when `scheduled_at` is omitted. The campaign moves to `SCHEDULED`; at the send time the audience is resolved again and one message per recipient is queued. With `send_in_recipient_timezone`, contacts with a known time zone get it at that local time.',
            '',
            'Before scheduling, the pre-send checks run. The call fails with:',
            '',
            '- `409` `campaign_not_schedulable` unless the campaign is `DRAFT` or `APPROVED`.',
            '- `400` `campaign_preflight_failed` with the blocking `issues` when a check reports an error.',
            '- `409` `campaign_approval_required` when the policy requires approval and the campaign is not approved.',
            '- `400` `schedule_in_past` or `timezone_invalid`.',
            '',
            '`schedule_timezone` defaults to the campaign time zone, then UTC. Records a sensitive audit event and emits `communications.campaign.scheduled`.',
        ].join('\n'),
    })
    schedule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ScheduleCampaignDto) {
        return this.campaigns.schedule(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Unschedule a campaign',
        description: 'Takes a `SCHEDULED` campaign off the schedule before it starts. It returns to `APPROVED` when it had been approved, otherwise to `DRAFT`, and can be edited again. Answers `409` `campaign_not_scheduled` for other statuses and `409` `campaign_started` when sending began in the meantime. Records an audit event and emits `communications.campaign.unscheduled`.',
    })
    @ApiParam(CAMPAIGN_ID)
    @Post(':id/unschedule')
    @RequirePermission('communications.campaigns.send')
    unschedule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.unschedule(ctx, id);
    }

    @ApiOperation({
        summary: 'Pause a campaign',
        description: 'Pauses a campaign that is `SENDING`: messages not yet sent wait until you resume or cancel. Messages already handed to the provider are not recalled. Answers `409` `campaign_not_sending` for other statuses. Records an audit event and emits `communications.campaign.paused`.',
    })
    @ApiParam(CAMPAIGN_ID)
    @Post(':id/pause')
    @RequirePermission('communications.campaigns.send')
    pause(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.pause(ctx, id);
    }

    @ApiOperation({
        summary: 'Resume a campaign',
        description: 'Resumes a `PAUSED` campaign: it goes back to `SENDING` and the remaining messages are sent. Answers `409` `campaign_not_paused` for other statuses. Records a sensitive audit event and emits `communications.campaign.resumed`.',
    })
    @ApiParam(CAMPAIGN_ID)
    @Post(':id/resume')
    @RequirePermission('communications.campaigns.send')
    resume(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.resume(ctx, id);
    }

    @ApiOperation({
        summary: 'Cancel a campaign',
        description: 'Cancels a campaign that is `SCHEDULED`, `SENDING` or `PAUSED`. It moves to `CANCELLED`, queued and scheduled messages are cancelled, recipients still waiting are marked excluded with reason `cancelled`, and future runs of a repeating campaign stop. Messages already sent stay in the history and statistics. This cannot be undone; duplicate the campaign to send it again. Answers `409` `campaign_not_live` for other statuses. Records an audit event and emits `communications.campaign.cancelled`.',
    })
    @ApiParam(CAMPAIGN_ID)
    @Post(':id/cancel')
    @RequirePermission('communications.campaigns.send')
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.cancel(ctx, id);
    }

    @ApiOperation({
        summary: 'Duplicate a campaign',
        description: 'Creates a new `DRAFT` copy of a campaign in any status, named "<name> (copy)" and owned by you. Content, sender, settings, schedule time zone, repeat rule, A/B settings, audiences and variants are copied; statistics, recipients, approvals and the schedule are not. Records an audit event and emits `communications.campaign.created`. Returns the new campaign.',
    })
    @ApiParam(CAMPAIGN_ID)
    @Post(':id/duplicate')
    @RequirePermission('communications.campaigns.create')
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.duplicate(ctx, id);
    }

    @ApiOperation({
        summary: 'Archive a campaign',
        description: 'Archives a campaign so it no longer appears in the default campaign list. Its history and statistics are kept and it can be restored at any time. Answers `409` `campaign_live` for a scheduled, sending or paused campaign; cancel it first. Records an audit event and emits `communications.campaign.archived`.',
    })
    @ApiParam(CAMPAIGN_ID)
    @Post(':id/archive')
    @RequirePermission('communications.campaigns.archive')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.archive(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore an archived campaign',
        description: 'Brings an archived campaign back to the campaign list, keeping its status. Records an audit event and emits `communications.campaign.restored`.',
    })
    @ApiParam(CAMPAIGN_ID)
    @Post(':id/restore')
    @RequirePermission('communications.campaigns.archive')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.archive(ctx, id, false);
    }

    @ApiOperation({
        summary: 'Delete a campaign',
        description: 'Moves a campaign that never sent messages to the Campaigns trash, where it can be restored until the trash retention period ends. Answers `409` `campaign_live` for a scheduled, sending or paused campaign, and `409` `campaign_has_history` when it already sent messages: such campaigns are kept for the record, so archive them instead.',
    })
    @ApiParam(CAMPAIGN_ID)
    @Delete(':id')
    @RequirePermission('communications.campaigns.delete')
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.campaigns.remove(ctx, id);
    }
}
