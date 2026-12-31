import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { IntegrationsService } from './integrations.service';
import { CreateIntegrationDto, IntegrationQuery, IntegrationQuerySchema, ReplaceSecretsDto, UpdateIntegrationDto, UpdateUsageLimitsDto } from './dto/integration.dto';

const READ = 'organizations.integrations.read';
const MANAGE = 'organizations.integrations.manage';

@ApiTags('Admin · Integrations')
@ApiBearerAuth()
@Controller('integrations')
@UseGuards(JwtGuard, PermissionsGuard)
export class IntegrationsController {
    constructor(private readonly integrations: IntegrationsService) { }

    @Get('providers')
    @RequirePermission(READ)
    @ApiOperation({
        summary: 'List supported providers',
        description: [
            'Returns the catalog of providers you can connect with your own credentials: OpenAI, Anthropic, TypeSafe, Resend, SendGrid, SMTP, Twilio, Stripe, Viva Wallet and Figma.',
            '',
            "Each entry gives the provider's `category`, its `secrets` fields (write-only) and `config` fields (with `required`, allowed `options` and `format`), whether it has a test mode, whether it can be the default connection of its category, whether it receives webhooks, and the `usageLimits` it supports. Use it to build the connect form and to know which keys `secrets`, `config` and `usage_limits` accept.",
        ].join('\n'),
    })
    providers() {
        return this.integrations.providers();
    }

    @Get()
    @RequirePermission(READ)
    @ApiOperation({
        summary: 'List integration connections',
        description: [
            "Lists the organization's provider connections, sorted by category and then by `name` (or `order_by`: `name`, `created_at`).",
            '',
            "Disconnected connections are hidden unless you pass `include_disconnected=true` or filter by `status`. `search` matches the connection name. Secrets are never returned: each item carries `secret_hints` (masked endings of each secret), the non-secret `config`, `status`, `mode`, `is_default`, verification and error timestamps, the branch it is restricted to and, for providers that receive webhooks, the `webhook_url` to paste into the provider's dashboard.",
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(IntegrationQuerySchema)) query: IntegrationQuery) {
        return this.integrations.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission(READ)
    @ApiOperation({
        summary: 'Get an integration connection',
        description: [
            'Returns one connection (same fields as the list, never the secrets) with its usage.',
            '',
            '- `usage`: one row per day for the last 30 days with `requests`, `failures`, `units` and `cost_usd` (`null` when the provider reports no cost).',
            '- `this_month`: calendar month to date (UTC) totals, which are compared with `usage_limits.monthly_spend_limit_usd`.',
            '',
            '`404` `integration_not_found` when the ID does not belong to your organization.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the integration connection (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.integrations.findOne(ctx, id);
    }

    @Post()
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Connect a provider',
        description: [
            "Connects a provider with your organization's own credentials. Secrets are encrypted at rest and never returned; only masked hints are stored for display.",
            '',
            'The credentials are verified against the provider right away. The connection is `ACTIVE` when verification passes, `ERROR` (with `last_error`) when it fails, and `PENDING` when the provider cannot be checked automatically. `mode` (`LIVE` or `TEST`) only applies to providers with a test mode; others are always `LIVE`.',
            '',
            'The connection becomes the default of its category and mode when you pass `make_default: true` or when there is no default yet (providers that cannot be defaults, such as TypeSafe, are never made default). Reusing the name of a disconnected connection reconnects that record.',
            '',
            'Records `integration.connected` and verification audit events and emits `organizations.integration.connected`.',
            '',
            '**Errors.** `409` `integration_name_taken`; `400` `integration_secret_required`, `integration_config_required` or `integration_config_invalid` (with `field`).',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateIntegrationDto) {
        return this.integrations.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Update an integration connection',
        description: [
            'Changes the name, non-secret configuration or branch restriction of a connection. Credentials are not re-verified; use the secrets endpoint to change secret values.',
            '',
            '`config` is merged into the stored configuration, so send only the keys you change; the result must still contain every required field. Set `branch_id` to `null` to make the connection available to the whole organization.',
            '',
            'Records an `integration.updated` audit event and emits `organizations.integration.updated`. `409` `integration_name_taken` when another connection uses the name; `400` `integration_config_invalid` or `integration_config_required`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the integration connection (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateIntegrationDto) {
        return this.integrations.update(ctx, id, dto);
    }

    @Put(':id/usage-limits')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Set usage limits',
        description: [
            "Replaces the connection's usage limits with the values you send. Only limits declared by the provider (see `usageLimits` in the providers list) are accepted, such as `monthly_spend_limit_usd` for AI providers. The AI layer checks these limits before every call.",
            '',
            'A number sets a limit; `null` or an omitted key removes it. USD values are rounded to cents. Changing the monthly spend limit resets its 80% and 100% alerts for the month.',
            '',
            'Records an `integration.usage_limits_changed` audit event with the old and new values.',
            '',
            '**Errors.** `400` `integration_usage_limits_unsupported` when the provider has no limits; `400` `integration_usage_limit_invalid` (with `field`) for an unknown key or a value not above 0 or over the maximum; `409` `integration_disconnected`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the integration connection (UUID).' })
    usageLimits(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUsageLimitsDto) {
        return this.integrations.setUsageLimits(ctx, id, dto);
    }

    @Put(':id/secrets')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Replace secret values',
        description: [
            'Rotates one or more secret values of a connection. Send only the fields you replace; the others keep their stored values. The resulting credentials are verified against the provider again and the status is updated (`ACTIVE` or `ERROR`; a disabled connection stays disabled).',
            '',
            'Sets `rotated_at`, records `integration.secret_rotated` and verification audit events, and emits `organizations.integration.secret_rotated`.',
            '',
            '**Errors.** `400` `integration_secret_required` when no non-empty secret field of the provider is sent; `409` `integration_disconnected` (connect the provider again instead).',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the integration connection (UUID).' })
    secrets(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplaceSecretsDto) {
        return this.integrations.replaceSecrets(ctx, id, dto.secrets);
    }

    @Post(':id/verify')
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Verify an integration connection',
        description: [
            'Tests the stored credentials against the provider and updates `status`, `last_verified_at`, `last_error` and, when reported, `capabilities`. A disabled connection stays disabled.',
            '',
            'Returns the connection plus `verification`: `ok`, `automatic` (`false` when the provider cannot be checked automatically) and `error`. Records an `integration.verified` or `integration.verification_failed` audit event.',
            '',
            '`409` `integration_no_secret` when the connection has no stored credentials, for example after it was disconnected.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the integration connection (UUID).' })
    verify(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.integrations.verify(ctx, id);
    }

    @Post(':id/default')
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Make a connection the default',
        description: [
            'Makes this connection the one modules use for its category and mode (for example, the AI provider or email sender used by default). The previous default of the same category and mode is unset.',
            '',
            'Records an `integration.default_changed` audit event and emits `organizations.integration.default_changed`.',
            '',
            '**Errors.** `409` `integration_not_usable` when the connection is disabled or disconnected; `409` `integration_not_defaultable` for providers that cannot be defaults (TypeSafe only classifies and writes no text).',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the integration connection (UUID).' })
    setDefault(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.integrations.setDefault(ctx, id);
    }

    @Post(':id/enable')
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Enable an integration connection',
        description: [
            'Re-enables a disabled connection. Its status returns to `ERROR` if the last verification failed, `ACTIVE` if it was verified, or `PENDING` otherwise. It does not become the default again automatically.',
            '',
            'Enabling an already enabled connection changes nothing. Records an `integration.enabled` audit event and emits `organizations.integration.enabled`. `409` `integration_disconnected` for a disconnected connection.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the integration connection (UUID).' })
    enable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.integrations.setEnabled(ctx, id, true);
    }

    @Post(':id/disable')
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Disable an integration connection',
        description: [
            'Disables a connection without deleting its credentials, so it can be enabled again later. A disabled connection stops being the default of its category.',
            '',
            'Disabling an already disabled connection changes nothing. Records an `integration.disabled` audit event and emits `organizations.integration.disabled`. `409` `integration_disconnected` for a disconnected connection.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the integration connection (UUID).' })
    disable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.integrations.setEnabled(ctx, id, false);
    }

    @Delete(':id')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Disconnect an integration',
        description: [
            'Disconnects a provider: the encrypted secret and its hints are destroyed permanently, the webhook URL stops working and the connection is no longer the default. The record stays with status `DISCONNECTED` for history and usage reporting, and is hidden from the list unless you ask for disconnected connections.',
            '',
            'To use the provider again, connect it anew (reusing the same name reconnects this record). Disconnecting an already disconnected connection changes nothing. Records an `integration.disconnected` audit event and emits `organizations.integration.disconnected`. Returns the updated connection.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the integration connection (UUID).' })
    disconnect(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.integrations.disconnect(ctx, id);
    }
}
