import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { CreateRestrictionInput, CreateRestrictionSchema, DecideReportInput, DecideReportSchema, MessagingModerationService, ReportQuery, ReportQuerySchema } from '../services/moderation.service';
import {
    ExportInput, ExportSchema, LegalHoldInput, LegalHoldSchema, MessagingGovernanceService, RetentionPolicyInput, RetentionPolicySchema,
} from '../services/governance.service';
import {
    GuestQuery, GuestQuerySchema, InboundHookInput, InboundHookSchema, IntegrationInput, IntegrationSchema, MessagingAdminService, MessagingSettingsInput, MessagingSettingsSchema,
    OverviewQuery, OverviewQuerySchema, UpdateGuestInput, UpdateGuestSchema, UpdateIntegrationInput, UpdateIntegrationSchema,
} from '../services/messaging-admin.service';

const Flag = z.object({
    include_released: z.enum(['true', 'false']).optional().describe('Legal holds: `true` also returns released holds. Default: active holds only.'),
    active: z.enum(['true', 'false']).optional().describe('Restrictions: `false` returns all restrictions, including lifted and expired ones. Default: active only.'),
});

/** Messaging administration: overview, moderation, retention / legal hold / export, guests, settings, integrations (12 §49–55, §80–82). */
@ApiTags('Messaging · Admin')
@ApiBearerAuth()
@Controller('messaging')
@UseGuards(JwtGuard, PermissionsGuard)
export class MessagingAdminController {
    constructor(
        private readonly admin: MessagingAdminService,
        private readonly moderation: MessagingModerationService,
        private readonly governance: MessagingGovernanceService,
    ) { }

    // --- overview
    @Get('admin/overview')
    @RequireAnyPermission('messaging.analytics.read', 'messaging.settings.manage')
    @ApiOperation({
        summary: 'Get messaging usage overview',
        description: [
            'Returns organization-wide usage figures for the last `range` (7, 30 or 90 days). Only aggregates: no message content and no per-person statistics. System messages are not counted.',
            '',
            '- `totals`: messages, direct messages, thread replies, reactions, files, calls, active members (distinct authors), members, guests, open reports, active restrictions, stored files and storage bytes, archived channels;',
            '- `channels_by_kind`: active channels per kind;',
            '- `top_channels`: the 8 busiest channels (direct messages excluded);',
            '- `series`: messages per day.',
        ].join('\n'),
    })
    overview(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(OverviewQuerySchema)) q: OverviewQuery) {
        return this.admin.overview(ctx, q);
    }

    // --- moderation
    @ApiOperation({
        summary: 'List message reports',
        description: [
            'Returns reported messages, newest first. By default only reports that are `OPEN` or `UNDER_REVIEW`; use `status` for another state and `channel_id` to narrow to one channel. `counts` gives the number of reports per status across the organization.',
            '',
            'Moderators see the reported message even in private channels and direct messages. Each report includes the reporter, the reason and details, the message with its author and channel, and whether it is `hidden`. Content erased by a moderator comes back empty. For encrypted messages, `disclosed_plaintext` and `disclosed_verified` show what the reporter chose to disclose.',
        ].join('\n'),
    })
    @Get('reports')
    @RequirePermission('messaging.moderation.manage')
    reports(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ReportQuerySchema)) q: ReportQuery) {
        return this.moderation.reports(ctx, q);
    }

    @Get('reports/:id')
    @RequirePermission('messaging.moderation.manage')
    @ApiParam({ name: 'id', description: 'ID of the message report (UUID).' })
    @ApiOperation({
        summary: 'Get a message report',
        description: 'Returns one report with the reported message, up to three top-level messages before and after it for context (text of deleted ones left empty), and the latest 10 mutes and bans of the author. Opening a report records the `message.report_viewed` audit event. `404` `report_not_found`.',
    })
    report(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.moderation.reportDetail(ctx, id);
    }

    @Patch('reports/:id')
    @RequirePermission('messaging.moderation.manage')
    @ApiParam({ name: 'id', description: 'ID of the message report (UUID).' })
    @ApiOperation({
        summary: 'Decide a message report',
        description: [
            'Moves a report to `UNDER_REVIEW`, or closes it as `ACTIONED` or `DISMISSED`, optionally acting on the message or its author:',
            '',
            '- `hide`: removes the message from view; the content is kept for audit.',
            '- `delete`: erases the content. Needs `messaging.messages.delete_any`.',
            '- `mute`: the author cannot post in that channel, for `restriction_hours` or indefinitely.',
            '- `ban`: like mute, and the author is removed from the channel. Needs `messaging.channel_members.manage`.',
            '- `warning` and `none`: only recorded on the report.',
            '',
            '`hide`, `delete`, `mute` and `ban` require status `ACTIONED` (`400` `report_status_invalid`). Closing a report closes the other open reports of the same message with the same outcome. Reports already closed answer `409` `report_closed`.',
            '',
            'Records the `message.report_<status>` audit event and emits `messaging.report.decided`. Returns the updated report.',
        ].join('\n'),
    })
    decide(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(DecideReportSchema)) dto: DecideReportInput) {
        return this.moderation.decide(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List mutes and bans',
        description: 'Returns member restrictions, newest first (up to 200), with the member and the channel (`null` for organization-wide). By default only active ones, not lifted and not expired; `active=false` returns all of them.',
    })
    @Get('restrictions')
    @RequirePermission('messaging.moderation.manage')
    restrictions(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(Flag)) q: { active?: string }) {
        return this.moderation.restrictions(ctx, q.active !== 'false');
    }

    @Post('restrictions')
    @RequirePermission('messaging.moderation.manage')
    @ApiOperation({
        summary: 'Mute or ban a member',
        description: [
            'Restricts a member in one channel, or everywhere in messaging when `channel_id` is omitted or `null`, until `expires_at` or indefinitely.',
            '',
            '- `MUTED`: posting and uploading are refused with `403` `messaging_restricted`.',
            '- `BANNED`: also removes the member from the channel, or from all channels except direct messages when organization-wide. Needs `messaging.channel_members.manage`.',
            '',
            'Errors: `400` `restrict_self`, `404` `membership_not_found` or `channel_not_found`. Records the `messaging.member.muted` or `messaging.member.banned` audit event and emits `messaging.member.restricted`. Returns the restriction.',
        ].join('\n'),
    })
    restrict(@CurrentOrg() ctx: OrgContext, @Body(ZBody(CreateRestrictionSchema)) dto: CreateRestrictionInput) {
        return this.moderation.restrict(ctx, dto);
    }

    @ApiOperation({
        summary: 'Lift a mute or ban',
        description: 'Ends a restriction now, so the member can post again. People removed from channels by a ban are not added back. Lifting a lifted restriction returns it unchanged. `404` `restriction_not_found`. Records the `messaging.member.restriction_lifted` audit event and emits the event of the same name.',
    })
    @Post('restrictions/:id/lift')
    @RequirePermission('messaging.moderation.manage')
    @ApiParam({ name: 'id', description: 'ID of the restriction (UUID).' })
    lift(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.moderation.lift(ctx, id);
    }

    // --- retention, legal holds, exports
    @ApiOperation({
        summary: 'List retention policies',
        description: 'Returns the organization\'s message retention policies, ordered by scope and name, with the branch, team or channels each one applies to and when it was last applied.',
    })
    @Get('retention-policies')
    @RequireAnyPermission('messaging.retention.manage', 'messaging.audit.read')
    policies(@CurrentOrg() ctx: OrgContext) {
        return this.governance.policies(ctx);
    }

    @ApiOperation({
        summary: 'Create a retention policy',
        description: [
            'Defines how long messages are kept. Each channel follows its most specific matching policy: `CHANNEL` > `CHANNEL_KIND` > `TEAM` > `BRANCH` > `ORGANIZATION`; among equals, the one marked `is_default` wins.',
            '',
            '- `UNLIMITED`: keep forever.',
            '- `DELETE`: after `retention_days`, erase message text, ciphertext and edit history, plus reactions, attachments and metadata as configured. Permanent.',
            '- `ARCHIVE`: archive channels (not direct messages) with no messages for `retention_days`.',
            '',
            'Policies are applied every night; messages under an active legal hold are never touched. For `CHANNEL` scope, list the channels in `channel_ids`.',
            '',
            'Errors: `400` when a required scope field or `retention_days` is missing; `404` `branch_not_found`, `team_not_found` or `channel_not_found`. Records the `messaging.retention_policy.created` audit event and emits the event of the same name.',
        ].join('\n'),
    })
    @Post('retention-policies')
    @RequirePermission('messaging.retention.manage')
    createPolicy(@CurrentOrg() ctx: OrgContext, @Body(ZBody(RetentionPolicySchema)) dto: RetentionPolicyInput) {
        return this.governance.createPolicy(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a retention policy',
        description: 'Replaces a retention policy with the body you send (same fields and rules as creating one). When `channel_ids` is sent, it replaces the channels assigned to the policy. `404` `policy_not_found`. Records the `messaging.retention_policy.updated` audit event and emits the event of the same name.',
    })
    @Put('retention-policies/:id')
    @RequirePermission('messaging.retention.manage')
    @ApiParam({ name: 'id', description: 'ID of the retention policy (UUID).' })
    updatePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(RetentionPolicySchema)) dto: RetentionPolicyInput) {
        return this.governance.updatePolicy(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Delete a retention policy',
        description: 'Deletes a retention policy. Channels that followed it fall back to the next matching policy, or keep messages forever when none matches. Messages already erased are not restored. `404` `policy_not_found`. Records the `messaging.retention_policy.deleted` audit event and emits the event of the same name.',
    })
    @Delete('retention-policies/:id')
    @RequirePermission('messaging.retention.manage')
    @ApiParam({ name: 'id', description: 'ID of the retention policy (UUID).' })
    deletePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.governance.deletePolicy(ctx, id);
    }

    @Post('retention-policies/:id/preview')
    @RequirePermission('messaging.retention.manage')
    @ApiParam({ name: 'id', description: 'ID of the retention policy (UUID).' })
    @ApiOperation({
        summary: 'Preview a retention policy',
        description: 'Dry run: counts what the policy would do right now in the channels where it is the effective policy, without changing anything. Returns per policy the `messages` and `attachments` that would be deleted, the `channels_archived`, and `held_skipped` (messages protected by legal holds), plus the number of active holds in `held_by`. `404` `policy_not_found`.',
    })
    preview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.governance.runPolicy(ctx, id, true);
    }

    @Post('retention-policies/:id/run')
    @RequirePermission('messaging.retention.manage')
    @ApiParam({ name: 'id', description: 'ID of the retention policy (UUID).' })
    @ApiOperation({
        summary: 'Run a retention policy now',
        description: [
            'Applies the policy immediately instead of waiting for the nightly run, in the channels where it is the effective policy. Deletions are permanent: text, ciphertext, edit history and pins are erased (and reactions, attachments and metadata as configured), and the messages are marked deleted with reason `retention`. Messages under an active legal hold are skipped.',
            '',
            'At most 5,000 messages are processed per channel in one run; run it again for the rest. Records the `messaging.retention.applied` audit event and returns the same summary as the preview. `404` `policy_not_found`.',
        ].join('\n'),
    })
    run(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.governance.runPolicy(ctx, id, false);
    }

    @ApiOperation({
        summary: 'List legal holds',
        description: 'Returns the organization\'s legal holds, newest first, with the names of the channels and members they cover. Only active holds unless `include_released=true`.',
    })
    @Get('legal-holds')
    @RequireAnyPermission('messaging.retention.manage', 'messaging.audit.read')
    holds(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(Flag)) q: { include_released?: string }) {
        return this.governance.holds(ctx, q.include_released === 'true');
    }

    @ApiOperation({
        summary: 'Create a legal hold',
        description: [
            'Preserves messages for legal or compliance reasons: everything in `channel_ids` and everything written by `membership_ids`, optionally limited to a date range (inclusive). Give at least one channel or person.',
            '',
            'While the hold is active, retention policies skip these messages, and self-destructing messages only disappear from view while their content is kept. `404` `channel_not_found` or `membership_not_found`. Records the `messaging.legal_hold.created` audit event and emits the event of the same name.',
        ].join('\n'),
    })
    @Post('legal-holds')
    @RequirePermission('messaging.retention.manage')
    createHold(@CurrentOrg() ctx: OrgContext, @Body(ZBody(LegalHoldSchema)) dto: LegalHoldInput) {
        return this.governance.createHold(ctx, dto);
    }

    @ApiOperation({
        summary: 'Release a legal hold',
        description: 'Ends a legal hold; from then on retention policies apply to its messages again. `409` `legal_hold_released` when already released; `404` `legal_hold_not_found`. Records the `messaging.legal_hold.released` audit event and emits the event of the same name.',
    })
    @Post('legal-holds/:id/release')
    @RequirePermission('messaging.retention.manage')
    @ApiParam({ name: 'id', description: 'ID of the legal hold (UUID).' })
    releaseHold(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.governance.releaseHold(ctx, id);
    }

    @ApiOperation({
        summary: 'List message exports',
        description: 'Returns the 50 most recent export jobs, newest first, with who requested them, the filters, counts and status (`PENDING`, `RUNNING`, `COMPLETED`, `FAILED` with an `error`, or `EXPIRED` once a completed file is older than 7 days).',
    })
    @Get('exports')
    @RequirePermission('messaging.data.export')
    exports(@CurrentOrg() ctx: OrgContext) {
        return this.governance.exports(ctx);
    }

    @Post('exports')
    @RequirePermission('messaging.data.export')
    @ApiOperation({
        summary: 'Request a message export',
        description: [
            'Starts a background export of messages as JSON, CSV or HTML, filtered by channels, channel kinds, author and date range, with options for thread replies, reactions and attachment metadata. Returns the job; poll the export list for its status.',
            '',
            '- At most 50,000 messages per export; JSON marks a cut-off export with `truncated: true`.',
            '- Deleted messages appear as `[removed: <reason>]`. End-to-end encrypted messages appear as `[end-to-end encrypted]`; JSON exports also carry their ciphertext, which nobody but the members can decrypt.',
            '- The file is stored as a sensitive document and can be downloaded for 7 days. The requester is notified when it is ready.',
            '- The job runs with the requester\'s access and fails if they lose `messaging.data.export` in the meantime.',
            '',
            '`400` `export_member_required` for callers without a member identity; `404` `channel_not_found`. Records the `messaging.export.requested` audit event and emits the event of the same name.',
        ].join('\n'),
    })
    requestExport(@CurrentOrg() ctx: OrgContext, @Body(ZBody(ExportSchema)) dto: ExportInput) {
        return this.governance.requestExport(ctx, dto);
    }

    @ApiOperation({
        summary: 'Get an export download URL',
        description: 'Returns a signed, short-lived download URL for a completed export. `409` `export_not_ready` while it is still running or when it failed, `409` `export_expired` after 7 days, `404` `export_not_found`. Every download records the `messaging.export.downloaded` audit event.',
    })
    @Get('exports/:id/download')
    @RequirePermission('messaging.data.export')
    @ApiParam({ name: 'id', description: 'ID of the export job (UUID).' })
    download(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.governance.exportDownload(ctx, id);
    }

    // --- guests
    @ApiOperation({
        summary: 'List guests and external members',
        description: [
            'Returns the guests and external participants in your channels, grouped per person, each with their channel memberships (channel member `id`, channel, role, `access_expires_at`, `joined_at`, `last_viewed_at`). Up to 500 memberships are considered.',
            '',
            '`search` matches name, email and label; `expiring_days` keeps only memberships whose access ends within that many days (including ones already expired). The response also lists pending channel `invitations` and whether guest and external access are enabled for the organization.',
        ].join('\n'),
    })
    @Get('guests')
    @RequirePermission('messaging.external_users.manage')
    guests(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(GuestQuerySchema)) q: GuestQuery) {
        return this.admin.guests(ctx, q);
    }

    @ApiOperation({
        summary: 'Update guest access',
        description: 'Changes when a guest\'s access to one channel expires (`access_expires_at`, `null` for no expiry) and, optionally, the label shown next to their name. `404` `guest_not_found`. Records the `messaging.guest.updated` audit event and emits the event of the same name.',
    })
    @Patch('guests/:memberId')
    @RequirePermission('messaging.external_users.manage')
    @ApiParam({ name: 'memberId', description: 'Channel member ID of the guest (UUID): a membership `id` from the guest list.' })
    updateGuest(@CurrentOrg() ctx: OrgContext, @Param('memberId', ParseUUIDPipe) id: string, @Body(ZBody(UpdateGuestSchema)) dto: UpdateGuestInput) {
        return this.admin.updateGuest(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Remove a guest from a channel',
        description: 'Removes a guest or external participant from one channel; their other channel memberships are not affected. `404` `guest_not_found`. Records the `messaging.guest.removed` audit event and emits the event of the same name.',
    })
    @Delete('guests/:memberId')
    @RequirePermission('messaging.external_users.manage')
    @ApiParam({ name: 'memberId', description: 'Channel member ID of the guest (UUID): a membership `id` from the guest list.' })
    removeGuest(@CurrentOrg() ctx: OrgContext, @Param('memberId', ParseUUIDPipe) id: string) {
        return this.admin.removeGuest(ctx, id);
    }

    @ApiOperation({
        summary: 'Revoke a channel invitation',
        description: 'Revokes a pending invitation to a channel so it can no longer be accepted. `409` `invitation_not_pending` for invitations that were already accepted, expired or revoked; `404` `invitation_not_found`. Records the `messaging.guest.invitation_revoked` audit event.',
    })
    @Post('invitations/:id/revoke')
    @RequirePermission('messaging.external_users.manage')
    @ApiParam({ name: 'id', description: 'ID of the channel invitation (UUID).' })
    revoke(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.revokeInvitation(ctx, id);
    }

    // --- settings
    @ApiOperation({
        summary: 'Get messaging settings',
        description: 'Returns the organization\'s messaging settings: editing and deletion rules, reactions, read receipts, presence, guest and external access, mention and announcement policies, calls, file policy and the end-to-end encryption policy. When the settings were never saved, the defaults are returned with `persisted: false`.',
    })
    @Get('settings')
    @RequireAnyPermission('messaging.settings.manage', 'messaging.audit.read')
    settings(@CurrentOrg() ctx: OrgContext) {
        return this.admin.getSettings(ctx);
    }

    @ApiOperation({
        summary: 'Update messaging settings',
        description: [
            'Changes organization messaging settings. Send only the fields you want to change. The settings take effect immediately for everyone, for example the edit and delete windows, allowed reactions, who may use broadcast mentions, whether calls are enabled and the file size and extension limits for uploads.',
            '',
            'Changing `encryption_enabled` or `encryption_allowed_kinds` also needs `messaging.encryption.manage` (`403` `permission_denied`). Turning encryption off only stops new encrypted conversations; existing ones stay encrypted and readable.',
            '',
            'Records the `messaging.settings.updated` audit event with the changed values (plus `messaging.encryption.policy_changed` when the encryption policy changed) and emits `messaging.settings.updated`. Returns the saved settings.',
        ].join('\n'),
    })
    @Patch('settings')
    @RequirePermission('messaging.settings.manage')
    updateSettings(@CurrentOrg() ctx: OrgContext, @Body(ZBody(MessagingSettingsSchema)) dto: MessagingSettingsInput) {
        return this.admin.updateSettings(ctx, dto);
    }

    // --- integrations
    @ApiOperation({
        summary: 'List integrations',
        description: 'Returns the connected integrations (inbound webhooks and bots), newest first, with their default channel, number of messages posted, status, last event and last error. Tokens and signing secrets are never returned; `has_token` and `has_signing_secret` tell you whether they are set.',
    })
    @Get('integrations')
    @RequirePermission('messaging.integrations.manage')
    integrations(@CurrentOrg() ctx: OrgContext) {
        return this.admin.integrations(ctx);
    }

    @Post('integrations')
    @RequirePermission('messaging.integrations.manage')
    @ApiOperation({
        summary: 'Create an integration',
        description: [
            'Creates an inbound webhook or bot that posts messages into channels. The response contains the `token`, the `signing_secret` and the `webhook_path` once; store them, they cannot be shown again (rotate them if lost).',
            '',
            '**Posting.** An external system sends `POST /messaging/hooks/{token}` with `{ "text": "…" }` and optionally `channel_id` (the default channel or one of `allowed_channel_ids`), `event_id` (retries with the same ID post once) and `source`. Posts are limited to `rate_limit_per_minute` (default 30; `429` `integration_rate_limited` above it).',
            '',
            '**Signatures.** With `require_signature: true` every post needs `X-Lq-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" with the signing secret>`, at most 5 minutes old.',
            '',
            'Channels must be active and not direct messages (`404` `channel_not_found`), and not end-to-end encrypted (`400` `encrypted_conversation`). `409` `integration_name_taken`. Records the `messaging.integration.created` audit event and emits the event of the same name.',
        ].join('\n'),
    })
    createIntegration(@CurrentOrg() ctx: OrgContext, @Body(ZBody(IntegrationSchema)) dto: IntegrationInput) {
        return this.admin.createIntegration(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update an integration',
        description: 'Changes an integration\'s name, description, bot name, channels, rate limit or signature requirement, or disables and re-enables it with `status` (`ACTIVE` also clears the last error). Send only the fields you want to change. The token is not affected. `404` `integration_not_found`; `404` `channel_not_found`; `400` `encrypted_conversation` for an end-to-end encrypted channel. Records the `messaging.integration.updated` audit event and emits the event of the same name.',
    })
    @Patch('integrations/:id')
    @RequirePermission('messaging.integrations.manage')
    @ApiParam({ name: 'id', description: 'ID of the integration (UUID).' })
    updateIntegration(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(UpdateIntegrationSchema)) dto: UpdateIntegrationInput) {
        return this.admin.updateIntegration(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Rotate integration credentials',
        description: 'Issues a new token and signing secret for an integration and returns them once, with the new `webhook_path`. The old token and secret stop working immediately, so update the sending system right away. `404` `integration_not_found`. Records the `messaging.integration.token_rotated` audit event.',
    })
    @Post('integrations/:id/rotate-token')
    @RequirePermission('messaging.integrations.manage')
    @ApiParam({ name: 'id', description: 'ID of the integration (UUID).' })
    rotate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.rotateToken(ctx, id);
    }

    @ApiOperation({
        summary: 'Send a test message through an integration',
        description: 'Posts a test message from the integration into its default channel, so you can check the setup. `409` `integration_disabled` when the integration is not active. Returns the message `id`.',
    })
    @Post('integrations/:id/test')
    @RequirePermission('messaging.integrations.manage')
    @ApiParam({ name: 'id', description: 'ID of the integration (UUID).' })
    test(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.testIntegration(ctx, id);
    }

    @ApiOperation({
        summary: 'Disconnect an integration',
        description: 'Disconnects an integration for good: its token and signing secret are erased, inbound posts are refused and it disappears from the list. Messages it already posted stay. To connect the system again, create a new integration. `404` `integration_not_found`. Records the `messaging.integration.disconnected` audit event and emits the event of the same name.',
    })
    @Delete('integrations/:id')
    @RequirePermission('messaging.integrations.manage')
    @ApiParam({ name: 'id', description: 'ID of the integration (UUID).' })
    disconnect(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.disconnectIntegration(ctx, id);
    }
}

/** Public inbound webhook of messaging integrations (the token in the path is the credential; only its sha256 is stored). */
@ApiTags('Messaging · Hooks')
@Controller('messaging/hooks')
export class MessagingHooksController {
    constructor(private readonly admin: MessagingAdminService) { }

    @ApiOperation({
        summary: 'Post a message through an inbound webhook',
        description: [
            'Public endpoint for external systems: posts `text` into the integration\'s default channel, or into `channel_id` when it is one of the allowed channels (`403` `integration_channel_denied`). A channel that has since been end-to-end encrypted refuses the post (`400` `encrypted_conversation`, also stored as the integration\'s last error). The token in the path is the credential; no bearer token is used.',
            '',
            'Retries with the same `event_id` return the first message with `duplicate: true`. Posts are rate limited per integration (`429` `integration_rate_limited`). When the integration requires signatures, send `X-Lq-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">` (`401` `hook_signature_invalid`). `401` `hook_token_invalid`, `403` `integration_disabled`.',
        ].join('\n'),
    })
    @Post(':token')
    @Public()
    @HttpCode(200)
    @ApiExcludeEndpoint()
    @ApiParam({ name: 'token', description: 'Inbound token of the integration (starts with `lqm_`), returned when the integration was created or its token rotated.' })
    inbound(@Param('token') token: string, @Body(ZBody(InboundHookSchema)) dto: InboundHookInput, @Req() req: Request & { rawBody?: Buffer }) {
        const header = req.headers['x-lq-signature'];
        return this.admin.inbound(token, dto, { header: Array.isArray(header) ? header[0] : header, rawBody: req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body ?? {}) });
    }
}
