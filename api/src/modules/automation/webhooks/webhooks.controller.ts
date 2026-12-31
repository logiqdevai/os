import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { OutboundWebhookStatus } from 'generated/prisma';
import type { Request } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { WebhooksService } from './webhooks.service';
import { CreateInboundWebhookDto, CreateOutboundWebhookDto, DeliveryQuery, DeliveryQuerySchema, OutboundQuery, OutboundQuerySchema, UpdateInboundWebhookDto, UpdateOutboundWebhookDto } from './dto/webhook.dto';

const OUTBOUND_ID = { name: 'id', description: 'ID of the outbound webhook endpoint (UUID).' };
const INBOUND_ID = { name: 'id', description: 'ID of the inbound webhook endpoint (UUID).' };
const DELIVERY_ID = { name: 'id', description: 'ID of the webhook delivery (UUID).' };

/** The whole webhooks screen is sensitive (URLs, secrets): reads need automation.webhooks.read, writes .manage. */
@ApiTags('Automation · Webhooks')
@ApiBearerAuth()
@Controller('automation/webhooks')
@UseGuards(JwtGuard, PermissionsGuard)
export class WebhooksController {
    constructor(private readonly webhooks: WebhooksService) { }

    @Get('outbound')
    @RequirePermission('automation.webhooks.read')
    @ApiOperation({
        summary: 'List outbound webhook endpoints',
        description: 'Returns a page of the endpoints that receive your organization\'s events, newest first by default (`order_by` accepts `name`, `created_at` and `last_delivery_at`). Each endpoint has its URL, subscribed events, status, retry settings, failure counters, last delivery times and `secret_hint` (the last characters of the signing secret); the secret itself is never returned. Filter by `status`; `search` matches name and URL.',
    })
    listOutbound(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(OutboundQuerySchema)) query: OutboundQuery) {
        return this.webhooks.listOutbound(ctx, query);
    }

    @Post('outbound')
    @RequirePermission('automation.webhooks.manage')
    @ApiOperation({
        summary: 'Create an outbound webhook endpoint',
        description: [
            'Registers an HTTPS (or HTTP) endpoint that receives a `POST` for every event matching `subscribed_events` (exact keys, prefix wildcards such as `crm.*`, or `*`). The response includes `secret` (`whsec_…`) **only this once**; store it to verify signatures.',
            '',
            '**Payload.** JSON `{ id, type, organization_id, occurred_at, data: { entity_type, entity_id, object, changes } }`, where `type` is the event key and `object` the event payload. Headers: `x-logiqdev-event`, `x-logiqdev-delivery` (unique per delivery, use it to deduplicate), `x-logiqdev-api-version` when set, your static `headers`, and `x-logiqdev-signature`.',
            '',
            '**Signature.** `x-logiqdev-signature: t=<unix seconds>,v1=<hex>`, where `v1` is the HMAC-SHA256 of `<t>.<raw body>` with the secret. During the 24 hours after a secret rotation a second `v1=` signed with the previous secret is included.',
            '',
            '**Retries.** Any non-2xx response, timeout (`timeout_seconds`) or network error is retried up to `max_attempts` with exponential backoff starting at `retry_backoff_seconds` (capped at 6 hours), then dead-lettered. Redirects are not followed. After `disable_after_failures` consecutive failures the endpoint is set to `DISABLED`.',
            '',
            'URLs pointing to private or internal addresses are refused with `400` `webhook_url_invalid`. Records an audit event and publishes `automation.webhook.created`.',
        ].join('\n'),
    })
    createOutbound(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateOutboundWebhookDto) {
        return this.webhooks.createOutbound(ctx, dto);
    }

    @ApiOperation({
        summary: 'Get an outbound webhook endpoint',
        description: 'Returns one endpoint (without its secret) plus `stats_7d`: the number of deliveries per status over the last 7 days. Answers `404` `webhook_not_found`.',
    })
    @ApiParam(OUTBOUND_ID)
    @Get('outbound/:id')
    @RequirePermission('automation.webhooks.read')
    getOutbound(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.getOutbound(ctx, id);
    }

    @ApiOperation({
        summary: 'Update an outbound webhook endpoint',
        description: 'Changes an endpoint\'s name, URL, subscribed events, headers or retry settings; omitted fields keep their value. New URLs are checked like on create (`400` `webhook_url_invalid`). Deliveries already queued use the new settings when they are attempted. Records an audit event with the previous URL and subscriptions.',
    })
    @ApiParam(OUTBOUND_ID)
    @Patch('outbound/:id')
    @RequirePermission('automation.webhooks.manage')
    updateOutbound(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOutboundWebhookDto) {
        return this.webhooks.updateOutbound(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Delete an outbound webhook endpoint',
        description: 'Permanently deletes the endpoint; no further events are sent to it. Records an audit event and returns `{ success: true }`.',
    })
    @ApiParam(OUTBOUND_ID)
    @Delete('outbound/:id')
    @RequirePermission('automation.webhooks.manage')
    removeOutbound(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.removeOutbound(ctx, id);
    }

    @ApiOperation({
        summary: 'Pause an outbound webhook endpoint',
        description: 'Sets the endpoint to `PAUSED`. Events keep being queued for it but are held, without using attempts or counting failures, until you resume it. Test deliveries and workflow webhook steps still go out. Records an audit event.',
    })
    @ApiParam(OUTBOUND_ID)
    @Post('outbound/:id/pause')
    @RequirePermission('automation.webhooks.manage')
    pause(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.setOutboundStatus(ctx, id, OutboundWebhookStatus.PAUSED);
    }

    @ApiOperation({
        summary: 'Resume an outbound webhook endpoint',
        description: 'Sets a paused or automatically disabled endpoint back to `ACTIVE`, resets its consecutive failure counter and clears the disable reason. Held deliveries are then sent. Records an audit event.',
    })
    @ApiParam(OUTBOUND_ID)
    @Post('outbound/:id/resume')
    @RequirePermission('automation.webhooks.manage')
    resume(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.setOutboundStatus(ctx, id, OutboundWebhookStatus.ACTIVE);
    }

    @Post('outbound/:id/rotate-secret')
    @ApiParam(OUTBOUND_ID)
    @RequirePermission('automation.webhooks.manage')
    @ApiOperation({
        summary: 'Rotate an outbound signing secret',
        description: 'Generates a new signing secret and returns it **once** as `{ id, secret, previous_secret_expires_at }`. For the next 24 hours every delivery carries two `v1=` signatures (new and previous secret), so you can switch your receiver without dropping events. Records an audit event.',
    })
    rotate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.rotateOutboundSecret(ctx, id);
    }

    @Post('outbound/:id/test')
    @ApiParam(OUTBOUND_ID)
    @RequirePermission('automation.webhooks.manage')
    @ApiOperation({
        summary: 'Send a test delivery',
        description: 'Sends one signed `webhook.test` event to the endpoint right away (even when it is paused) and returns the delivery with the response status code, body excerpt, duration and error. The test is attempted once, without retries. Records an audit event.',
    })
    test(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.sendTest(ctx, id);
    }

    @ApiOperation({
        summary: 'List webhook deliveries',
        description: 'Returns a page of outbound deliveries, newest first: endpoint, event key, status, attempt of `max_attempts`, `next_retry_at`, response status code, error, duration and delivery time. Filter by `webhook_id`, `status` and exact `event_key`. Request and response details are on the delivery detail.',
    })
    @Get('deliveries')
    @RequirePermission('automation.webhooks.read')
    deliveries(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DeliveryQuerySchema)) query: DeliveryQuery) {
        return this.webhooks.listDeliveries(ctx, query);
    }

    @ApiOperation({
        summary: 'Get a webhook delivery',
        description: 'Returns one delivery with the payload sent, the request headers (without the signature), the response status code, headers and body (first 4,000 characters), timing, attempts and error. Answers `404` `delivery_not_found`.',
    })
    @ApiParam(DELIVERY_ID)
    @Get('deliveries/:id')
    @RequirePermission('automation.webhooks.read')
    delivery(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.getDelivery(ctx, id);
    }

    @ApiOperation({
        summary: 'Retry a webhook delivery',
        description: 'Attempts a failed, dead-lettered or pending delivery once more, right away, and returns the updated delivery. Answers `409` `delivery_succeeded` for a delivery that already succeeded. A delivery to a paused or disabled endpoint stays held until the endpoint is resumed. Records an audit event.',
    })
    @ApiParam(DELIVERY_ID)
    @Post('deliveries/:id/retry')
    @RequirePermission('automation.webhooks.manage')
    retryDelivery(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.retryDelivery(ctx, id);
    }

    @ApiOperation({
        summary: 'List inbound webhook endpoints',
        description: 'Returns all inbound endpoints of the organization, newest first, without secrets. Each has its `slug`, `url_path` (`/automation/hooks/in/<slug>`), `event_key` (`inbound_webhook.<slug>`), authentication scheme, status, linked workflow (`rule`), IP allow-list, rate limit and received / rejected counters with the last rejection reason.',
    })
    @Get('inbound')
    @RequirePermission('automation.webhooks.read')
    listInbound(@CurrentOrg() ctx: OrgContext) {
        return this.webhooks.listInbound(ctx);
    }

    @Post('inbound')
    @RequirePermission('automation.webhooks.manage')
    @ApiOperation({
        summary: 'Create an inbound webhook endpoint',
        description: [
            'Creates a public URL (`/automation/hooks/in/<slug>`) that external systems call to trigger workflows. The response includes `secret` (`whin_…`) **only this once**. The slug is generated from the name when omitted.',
            '',
            'Every accepted call publishes the event `inbound_webhook.<slug>`: workflows with that `INBOUND_WEBHOOK` trigger start, and so does the linked workflow (`rule_id`) whatever its trigger. Linking a workflow needs `automation.rules.update`.',
            '',
            '**Errors.** `404` `rule_not_found`; `403` `permission_denied`; `409` `slug_taken`. Records an audit event.',
        ].join('\n'),
    })
    createInbound(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateInboundWebhookDto) {
        return this.webhooks.createInbound(ctx, dto);
    }

    @ApiOperation({
        summary: 'Get an inbound webhook endpoint',
        description: 'Returns one inbound endpoint without its secret, with its URL path, event key, linked workflow and counters. Answers `404` `inbound_webhook_not_found`.',
    })
    @ApiParam(INBOUND_ID)
    @Get('inbound/:id')
    @RequirePermission('automation.webhooks.read')
    getInbound(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.getInbound(ctx, id);
    }

    @ApiOperation({
        summary: 'Update an inbound webhook endpoint',
        description: 'Changes the name, authentication, linked workflow, IP allow-list, rate limit or status (`ACTIVE` / `PAUSED`); omitted fields keep their value. The slug cannot change (`400` `slug_immutable`); create a new endpoint instead. Answers `409` `inbound_revoked` for a revoked endpoint. Linking a workflow needs `automation.rules.update`. Records an audit event.',
    })
    @ApiParam(INBOUND_ID)
    @Patch('inbound/:id')
    @RequirePermission('automation.webhooks.manage')
    updateInbound(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateInboundWebhookDto) {
        return this.webhooks.updateInbound(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Rotate an inbound secret',
        description: 'Generates a new secret and returns it **once** as `{ id, secret }`. The old secret stops working immediately, so update the sender at the same time. Records an audit event.',
    })
    @ApiParam(INBOUND_ID)
    @Post('inbound/:id/rotate-secret')
    @RequirePermission('automation.webhooks.manage')
    rotateInbound(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.rotateInboundSecret(ctx, id);
    }

    @ApiOperation({
        summary: 'Revoke an inbound webhook endpoint',
        description: 'Permanently turns the endpoint off: its URL answers `404` from now on and it can no longer be edited. The record and its counters are kept. Records an audit event and returns the endpoint.',
    })
    @ApiParam(INBOUND_ID)
    @Post('inbound/:id/revoke')
    @RequirePermission('automation.webhooks.manage')
    revokeInbound(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.webhooks.revokeInbound(ctx, id);
    }
}

/** Public receiver for inbound webhooks: authenticated by the endpoint's signature / token, not a user credential. */
@ApiTags('Automation · Webhooks')
@Controller('automation/hooks')
export class InboundReceiverController {
    constructor(private readonly webhooks: WebhooksService) { }

    @Post('in/:slug')
    @Public()
    @HttpCode(202)
    @ApiParam({ name: 'slug', description: 'Slug of the inbound endpoint, as shown in its `url_path`.' })
    @ApiBody({ description: 'Any JSON body (up to 256 KB). It is published as `event.payload.body`; a non-JSON body is kept as `{ raw }` (first 10,000 characters).', schema: { type: 'object', additionalProperties: true, example: { form_id: 'contact', email: 'ana@example.com' } } })
    @ApiOperation({
        summary: 'Receive an inbound webhook',
        description: [
            'Public endpoint that external systems call; it takes no bearer token. The call is authenticated with the endpoint\'s secret according to its `auth_scheme`:',
            '',
            '- `HMAC_SHA256`: the signature header (default `x-signature`) carries the HMAC-SHA256 of the raw body as hex, `sha256=<hex>`, or `t=<unix seconds>,v1=<hex>` signed over `<t>.<raw body>` (timestamps older than 10 minutes are refused).',
            '- `BEARER_TOKEN`: `Authorization: Bearer <secret>` (or the configured header).',
            '- `BASIC`: HTTP Basic authentication with the secret as password.',
            '- `NONE`: no check.',
            '',
            'Answers `202` with `{ accepted: true, event_id }` and publishes `inbound_webhook.<slug>`. Send an `Idempotency-Key` header to deduplicate retries; without one, signed HMAC calls are deduplicated by signature. A duplicate answers `{ accepted: true, duplicate: true }` and starts nothing.',
            '',
            '**Errors.** `404` `not_found` (unknown or revoked slug), `401` `invalid_signature`, `403` `ip_not_allowed`, `413` `payload_too_large`, `429` `rate_limited` (default 120 calls per minute), `503` `endpoint_paused`. Rejections are counted on the endpoint.',
        ].join('\n'),
    })
    receive(@Param('slug') slug: string, @Req() req: Request & { rawBody?: Buffer }, @Body() body: unknown) {
        return this.webhooks.receive(slug, {
            rawBody: req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body ?? {}),
            body,
            headers: req.headers,
            ip: req.ip ?? null,
        });
    }
}
