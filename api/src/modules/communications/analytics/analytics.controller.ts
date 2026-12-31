import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { ModuleKey, Prisma } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { AnalyticsQuery, AnalyticsQuerySchema, AnalyticsService } from './analytics.service';
import { CommProviderService } from '../delivery/comm-provider.service';

export class UpdateCommSettingsDto {
    @ApiProperty({ required: false, description: 'Campaigns need an approval before they can be scheduled or sent. Combine with `approval_min_recipients` to require it only for large sends.' }) @IsOptional() @IsBoolean() approval_required?: boolean;
    @ApiProperty({ required: false, nullable: true, example: 500, description: 'When `approval_required` is on, only campaigns with at least this many recipients need approval. `null` means every campaign needs approval.' }) @IsOptional() @IsInt() @Min(1) approval_min_recipients?: number | null;
    @ApiProperty({ required: false, example: '21:00', description: 'Start of the quiet hours (`HH:mm`, 24-hour clock). Campaign messages due inside the window wait until it ends, in the recipient\'s time zone when the campaign sends in each recipient\'s time zone, else in `default_timezone` (UTC when unset). The window may cross midnight. Transactional and notification messages are never delayed. Send `null` to clear.' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) quiet_hours_start?: string | null;
    @ApiProperty({ required: false, example: '08:00', description: 'End of the quiet hours (`HH:mm`, 24-hour clock). Send `null` to clear.' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) quiet_hours_end?: string | null;
    @ApiProperty({ required: false, nullable: true, example: 2, description: 'Frequency cap: the most campaign messages one recipient gets in any 7 days (a CRM contact across channels, otherwise the address). A campaign message over the cap is skipped and its recipient excluded with reason `frequency_capped`. Test sends do not count. `null` for no cap.' }) @IsOptional() @IsInt() @Min(1) max_marketing_per_week?: number | null;
    @ApiProperty({ required: false, nullable: true, example: 'Acme Agency, 12 Example St, Athens', description: 'Postal address added to the automatic unsubscribe footer of campaign emails, as anti-spam rules require.' }) @IsOptional() @IsString() @MaxLength(500) footer_address?: string | null;
    @ApiProperty({ required: false, description: 'Double opt-in (default on): a new `OPTED_IN` consent becomes `PENDING_DOUBLE_OPT_IN`, and the contact gets an email or SMS with a confirmation link (valid 7 days). Only confirmed consents (`OPTED_IN`) count for campaigns that require consent. Turn it off to record opt-ins directly.' }) @IsOptional() @IsBoolean() double_opt_in_default?: boolean;
    @ApiProperty({ required: false, nullable: true, example: 'en', description: 'Default language code for new communications.' }) @IsOptional() @IsString() @MaxLength(12) default_language?: string | null;
    @ApiProperty({ required: false, nullable: true, example: 'Europe/Athens', description: 'Default IANA time zone for scheduling.' }) @IsOptional() @IsString() @MaxLength(60) default_timezone?: string | null;
}

@ApiTags('Communications · Analytics & settings')
@ApiBearerAuth()
@Controller('communications')
@UseGuards(JwtGuard, PermissionsGuard)
export class AnalyticsController {
    constructor(
        private readonly analytics: AnalyticsService,
        private readonly providers: CommProviderService,
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
    ) { }

    @Get('overview')
    @RequireAnyPermission('communications.campaigns.read', 'communications.messages.read')
    @ApiOperation({
        summary: 'Get the communications overview',
        description: [
            'Returns a dashboard snapshot of campaigns and delivery health in one call.',
            '',
            '- `campaigns_by_status`: number of non-archived campaigns per status.',
            '- `upcoming`: up to 6 campaigns that are scheduled, sending, paused or waiting for approval, earliest `scheduled_at` first.',
            '- `recent`: the 5 most recently completed campaigns with counters, `open_rate` and `click_rate` (percent, one decimal).',
            '- `providers`: email and SMS provider connection status, as returned by the provider status endpoint.',
            '- `failed_last_24h`: messages that failed or bounced in the last 24 hours (test sends excluded).',
        ].join('\n'),
    })
    overview(@CurrentOrg() ctx: OrgContext) {
        return this.analytics.overview(ctx);
    }

    @Get('analytics/summary')
    @RequirePermission('communications.analytics.read')
    @ApiOperation({
        summary: 'Get the delivery analytics summary',
        description: [
            'Returns delivery and engagement totals for a period, compared with the period of the same length right before it. Use it for reporting dashboards.',
            '',
            'The period runs from `from` to `to` (UTC days, inclusive) and defaults to the last 30 days. Filter by `channel`, `kind` or `campaign_id`; notification messages are excluded unless you ask for `kind=NOTIFICATION`.',
            '',
            'The response includes:',
            '',
            '- `totals`: sent, delivered, opened, unique opened, clicked, unique clicked, replied, bounced, failed, complained and unsubscribed counts.',
            '- `rates`: `delivery_rate`, `open_rate`, `click_rate`, `bounce_rate` and `unsubscribe_rate` as percentages with one decimal. Open, click and unsubscribe rates use delivered messages as the base (sent when nothing was delivered) and unique opens and clicks.',
            '- `previous`: the same totals and rates for the preceding period.',
            '- `series`: one row per day with sent, delivered, opened, clicked and bounced counts, plus the sent count split into `email` and `sms`. Days without activity are included with zeros.',
            '- `top_campaigns`: up to 5 campaigns started in the period with the most messages sent, with open and click rates.',
        ].join('\n'),
    })
    summary(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AnalyticsQuerySchema)) query: AnalyticsQuery) {
        return this.analytics.summary(ctx, query);
    }

    @Get('provider-status')
    @RequireAnyPermission('communications.campaigns.read', 'communications.messages.read', 'communications.settings.manage', 'communications.sender_identities.manage')
    @ApiOperation({
        summary: 'Get the email and SMS provider status',
        description: [
            "Shows which email and SMS providers the organization has connected, so you can tell whether messages can be sent on each channel. Providers are the organization's own integrations; no secrets are ever returned.",
            '',
            'The response has an `email` and an `sms` entry. Each has `connected` and, when a connection exists, its `connection_id`, `name`, `provider`, `status`, `last_error`, `last_used_at` and `default_from` (default sender address or number); when none exists it has a `reason` explaining what to connect.',
        ].join('\n'),
    })
    providerStatus(@CurrentOrg() ctx: OrgContext) {
        return this.providers.status(ctx.organization_id);
    }

    @Get('settings')
    @RequireAnyPermission('communications.settings.manage', 'communications.campaigns.read')
    @ApiOperation({
        summary: 'Get the communication settings',
        description: [
            'Returns the organization-wide communication policy: campaign approval rules (`approval_required`, `approval_min_recipients`), quiet hours, the weekly marketing cap, the `footer_address` used in campaign email footers, the double opt-in default, data retention periods and the default language and time zone.',
            '',
            'When the settings were never saved, the defaults are returned: no approval, no quiet hours, no cap and double opt-in on.',
        ].join('\n'),
    })
    async settings(@CurrentOrg() ctx: OrgContext) {
        return (await this.prisma.commSettings.findUnique({ where: { organization_id: ctx.organization_id } })) ?? {
            organization_id: ctx.organization_id, approval_required: false, approval_min_recipients: null, quiet_hours_start: null, quiet_hours_end: null,
            max_marketing_per_week: null, footer_address: null, double_opt_in_default: true, retention_days_bodies: null, retention_days_event_pii: null, default_language: null, default_timezone: null,
        };
    }

    @Patch('settings')
    @RequirePermission('communications.settings.manage')
    @ApiOperation({
        summary: 'Update the communication settings',
        description: [
            'Changes the organization-wide communication policy. Send only the fields to change; the settings are created on first save.',
            '',
            'Approval rules apply to campaigns from their next preflight check or scheduling attempt. Quiet hours and the weekly cap apply to every campaign message from its next send attempt; double opt-in to consents set afterwards. Records an audit event with the previous and new values and emits the `communications.settings.updated` event to webhooks and automations. Returns the saved settings.',
        ].join('\n'),
    })
    async updateSettings(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateCommSettingsDto) {
        const before = await this.prisma.commSettings.findUnique({ where: { organization_id: ctx.organization_id } });
        const data = { ...dto, updated_by_membership_id: ctx.membership_id } as Prisma.CommSettingsUncheckedUpdateInput;
        const row = await this.prisma.commSettings.upsert({
            where: { organization_id: ctx.organization_id },
            update: data,
            create: { ...(data as Prisma.CommSettingsUncheckedCreateInput), organization_id: ctx.organization_id },
        });
        await this.audit.record(ctx, 'communications.settings.updated', { resource_type: 'comm_settings', resource_id: ctx.organization_id, metadata: { before, after: dto, sensitive: true } });
        this.events.publish(ctx, { event_key: 'communications.settings.updated', module: ModuleKey.COMMUNICATION, entity_kind: 'comm_settings', entity_id: ctx.organization_id, payload: {}, changes: dto as Record<string, unknown> });
        return row;
    }
}
