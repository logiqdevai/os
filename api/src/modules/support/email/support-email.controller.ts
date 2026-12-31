import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SupportEmailService } from './support-email.service';

export class SetInboundSecretDto {
    @ApiProperty({ required: false, description: 'Signing secret of your Resend inbound webhook (starts with `whsec_`). Omit it to have a secret generated for SendGrid Inbound Parse or a generic forwarder.', example: 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw' })
    @IsOptional()
    @IsString()
    @MinLength(16)
    @MaxLength(200)
    secret?: string;
}

@ApiTags('Support · Email')
@ApiBearerAuth()
@Controller('support/channels')
@UseGuards(JwtGuard, PermissionsGuard)
export class SupportEmailSetupController {
    constructor(private readonly email: SupportEmailService) { }

    @Get(':id/email-setup')
    @RequireAnyPermission('support.inboxes.read', 'support.inboxes.manage')
    @ApiParam({ name: 'id', description: 'ID of the email support channel (UUID).' })
    @ApiOperation({
        summary: 'Get email channel setup',
        description: [
            'Returns what you need to connect an email channel: its address, the `inbound_url` to point your inbound email webhook or forwarder at, whether an inbound signing secret is set (the secret itself is never returned) and when, when the last email arrived, and whether the channel is verified.',
            '',
            '`outbound` tells whether the organization has an email sending connection for replies, with its name and provider, or the reason it is missing. Answers `400` `channel_not_email` for channels of another type.',
        ].join('\n'),
    })
    setup(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.email.setup(ctx, id);
    }

    @Post(':id/email-secret')
    @RequirePermission('support.inboxes.manage')
    @ApiParam({ name: 'id', description: 'ID of the email support channel (UUID).' })
    @ApiOperation({
        summary: 'Set the inbound email secret',
        description: [
            'Sets the secret that inbound email requests for this channel must be signed with, replacing any previous one. It is stored encrypted.',
            '',
            '- Paste the `whsec_…` signing secret of a Resend inbound webhook in `secret`; the response then has `secret: null`.',
            '- Or omit `secret` to generate one. The response returns it once in `secret`, together with `sendgrid_inbound_url`, the URL to use in SendGrid Inbound Parse (SendGrid cannot sign, so the secret is part of that URL).',
            '',
            'The response always includes `inbound_url`. Records an audit event. Answers `400` `channel_not_email` for channels of another type.',
        ].join('\n'),
    })
    setSecret(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetInboundSecretDto) {
        return this.email.setInboundSecret(ctx, id, dto.secret);
    }
}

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
