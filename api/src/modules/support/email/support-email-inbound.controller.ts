import { ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { Body, Controller, HttpCode, Param, Post, RawBodyRequest, Req, UseInterceptors } from '@nestjs/common';
import { SupportEmailService } from './support-email.service';
import { Request } from 'express';
import { AnyFilesInterceptor } from '@nestjs/platform-express';

/**
 * Inbound email webhooks (public). SendGrid Inbound Parse: secret in the URL (see below). Otherwise signature only: Svix headers (Resend inbound) or
 * `X-Logiq-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>` with JSON
 * `{ from, to[], subject, text, html?, message_id, in_reply_to?, references? }`.
 */
@ApiTags('Public · Support email')
@Public()
@Controller('support/email')
export class SupportEmailInboundController {
    constructor(private readonly email: SupportEmailService) { }

    @Post('inbound/:channelId')
    @HttpCode(200)
    @ApiParam({ name: 'channelId', description: 'ID of the email support channel the email is for (UUID).' })
    @ApiBody({
        description: 'A Resend inbound webhook event, or for generic forwarders a JSON email: `{ from, to[], subject, text, html?, message_id, in_reply_to?, references? }`. The raw body is what is signed.',
        schema: {
            type: 'object',
            properties: {
                from: { type: 'string', example: 'Ana Lee <ana@example.com>' },
                to: { type: 'array', items: { type: 'string' }, example: ['support@example.com'] },
                subject: { type: 'string' },
                text: { type: 'string' },
                html: { type: 'string' },
                message_id: { type: 'string', example: '<CAF=abc123@mail.example.com>' },
                in_reply_to: { type: 'string' },
                references: { type: 'string' },
            },
        },
    })
    @ApiOperation({
        summary: 'Receive an inbound email',
        description: [
            'Webhook for incoming email on an email channel; no login. Each request must be signed with the inbound secret of the channel, either with Svix headers (`svix-id`, `svix-timestamp`, `svix-signature`, as sent by Resend inbound webhooks) or with `X-Logiq-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`.',
            '',
            'The email is threaded into its conversation by the reply token in the address or subject, then by `In-Reply-To` / `References`; otherwise it opens a new conversation. Quoted reply text is stripped, a repeated `message_id` is ignored as a duplicate, and mail addressed to other mailboxes is ignored. The first email marks the channel as verified.',
            '',
            'Returns `received: true` with the `conversation_id`, or with `ignored` / `duplicate`. **Errors.** `401` `invalid_signature` or `inbound_not_configured`; `404` `channel_not_found` for an unknown or inactive channel; `400` `invalid_json` or `invalid_from`; `429` `rate_limited` above 120 requests per minute per channel and IP.',
        ].join('\n'),
    })
    inbound(@Param('channelId') channelId: string, @Req() req: RawBodyRequest<Request>) {
        const headers: Record<string, string | undefined> = {};
        for (const [k, v] of Object.entries(req.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v[0] : v;
        return this.email.inbound(channelId, {
            raw_body: req.rawBody?.toString('utf8') ?? JSON.stringify(req.body ?? {}),
            headers,
            ip: req.ip ?? null,
            user_agent: headers['user-agent'] ?? null,
        });
    }

    /** SendGrid Inbound Parse posts multipart form data and cannot sign: the channel's generated inbound secret is in the URL. Attachments are not stored. */
    @Post('inbound/:channelId/sendgrid/:token')
    @HttpCode(200)
    @UseInterceptors(AnyFilesInterceptor({ limits: { fileSize: 15 * 1024 * 1024, files: 20, fields: 50, fieldSize: 5 * 1024 * 1024 } }))
    @ApiParam({ name: 'channelId', description: 'ID of the email support channel the email is for (UUID).' })
    @ApiParam({ name: 'token', description: 'The generated inbound secret of the channel, as included in the `sendgrid_inbound_url`.' })
    @ApiConsumes('multipart/form-data')
    @ApiBody({ description: 'The multipart form fields SendGrid Inbound Parse posts (`from`, `to`, `subject`, `text`, `html`, `headers`, …), with "POST the raw, full MIME message" turned off. Attachments are accepted but not stored.', schema: { type: 'object', additionalProperties: true } })
    @ApiOperation({
        summary: 'Receive an inbound email from SendGrid',
        description: [
            'Webhook for SendGrid Inbound Parse on an email channel; no login. SendGrid cannot sign requests, so the generated inbound secret of the channel is part of the URL; use the `sendgrid_inbound_url` returned when the secret was generated.',
            '',
            'Threading, duplicate detection and verification work as for the signed inbound endpoint. **Errors.** `401` `invalid_signature` for a wrong token; `400` `sendgrid_raw_not_supported` when SendGrid posts the raw MIME message; `404` `channel_not_found`.',
        ].join('\n'),
    })
    inboundSendgrid(@Param('channelId') channelId: string, @Param('token') token: string, @Body() fields: Record<string, unknown>, @Req() req: Request) {
        return this.email.inboundSendgrid(channelId, token, fields ?? {}, { ip: req.ip ?? null, user_agent: req.headers['user-agent'] ?? null });
    }
}
