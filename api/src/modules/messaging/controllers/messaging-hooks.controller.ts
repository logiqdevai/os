import { ApiExcludeEndpoint, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, HttpCode, Param, Post, Req } from '@nestjs/common';
import { MessagingAdminService } from '../services/messaging-admin.service';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { ZBody } from '@/shared/pipes/zod-body.pipe';
import { InboundHookInput, InboundHookSchema } from '../dto/messaging-admin.dto';
import { Request } from 'express';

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
