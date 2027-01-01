import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, HttpCode, Param, Post, Req } from '@nestjs/common';
import { WebhooksService } from './webhooks.service';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { Request } from 'express';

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
