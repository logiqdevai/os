import { Body, Controller, Get, Headers, NotFoundException, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { SupportWidgetService } from './widget.service';
import { buildWidgetScript } from './widget-script';
import { StartWidgetConversationDto, WidgetIdentityRequestDto, WidgetMessageDto, WidgetMessagesQuery, WidgetMessagesQuerySchema } from './dto/widget.dto';
import { requestMeta } from '@/shared/utils/http/request-meta.utils';
import { WidgetRequestMeta } from './interfaces/widget.interface';

const meta = (req: Request): WidgetRequestMeta => ({
    ...requestMeta(req),
    origin: (req.headers.origin as string | undefined) ?? null,
});

/**
 * Website chat widget — public endpoints (no login). The embed key identifies the channel; the visitor's
 * conversation token (X-Widget-Token) is the credential for one conversation. CORS for /support/widget/* allows
 * any origin at the HTTP layer (main.ts); the service enforces SupportChannel.allowed_origins.
 */
@ApiTags('Public · Support widget')
@Public()
@Controller('support/widget')
export class SupportWidgetController {
    constructor(
        private readonly widget: SupportWidgetService,
        private readonly config: ConfigService,
    ) { }

    @Get(':file')
    @ApiParam({ name: 'file', description: 'Embed key of the channel followed by `.js`, for example `wk_AbC123.js`.' })
    @ApiOperation({
        summary: 'Get the widget script',
        description: 'Returns the JavaScript that embeds the chat widget on your site, without login. Add it with `<script src="https://<api-host>/support/widget/<key>.js" async></script>`. The page can then call `LogiqSupport("identify", {...})` for logged-in users and `LogiqSupport("show" | "hide")`. Cached for 5 minutes. Answers `404` `widget_not_found` when the key is unknown, the channel is inactive or Support is turned off for the organization.',
    })
    async script(@Param('file') file: string, @Res() res: Response) {
        if (!file.endsWith('.js')) throw new NotFoundException({ message: 'Not found', code: 'not_found' });
        const key = file.slice(0, -3);
        await this.widget.channelByKey(key);
        const apiBase = this.config.get<string>('API_URL') ?? `${res.req.protocol}://${res.req.get('host')}`;
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.send(buildWidgetScript(apiBase, key));
    }

    @Get(':key/config')
    @ApiParam({ name: 'key', description: 'Public embed key of the widget or live chat channel (starts with `wk_`).' })
    @ApiOperation({
        summary: 'Get the widget configuration',
        description: [
            'Returns what the widget needs to render, without login: title, welcome message, color (falls back to the organization brand color), position, whether an email is required, page rules, whether identity verification is on, organization name and logo.',
            '',
            '`office_hours` tells whether the chat is open now, with `next_open_at` and the offline message when closed. `ai_assistant` tells whether an AI assistant may answer first, with the notice to show visitors.',
            '',
            'Requests from sites not in the allowed origins of the channel answer `403` `widget_origin_not_allowed`. Rate limited per IP (`429` `rate_limited`).',
        ].join('\n'),
    })
    configFor(@Param('key') key: string, @Req() req: Request) {
        return this.widget.config(key, meta(req));
    }

    @Post(':key/conversations')
    @ApiParam({ name: 'key', description: 'Public embed key of the widget or live chat channel (starts with `wk_`).' })
    @ApiOperation({
        summary: 'Start a widget conversation',
        description: [
            'Starts a conversation from a website visitor, without login, and returns `token` with the thread so far. Store the token and send it as `X-Widget-Token` on later calls; it is the only credential for this conversation.',
            '',
            'Logged-in users of your app can be passed in `identity`; with an identity secret on the channel it must carry a valid `user_hash` (`401` `widget_identity_invalid`). A known email is matched to a CRM contact. Only the origin and path of `page_url` are kept.',
            '',
            'An email is required when the channel requires it or when the chat is outside office hours (`400` `widget_email_required`). Outside office hours, `offline: true` is returned and, when the inbox has an active email channel, the conversation is answered by email (`reply_by_email: true`).',
            '',
            'Publishes `support.conversation.created`. Rate limited to 5 new conversations per IP and channel every 10 minutes (`429` `rate_limited`).',
        ].join('\n'),
    })
    start(@Param('key') key: string, @Body() dto: StartWidgetConversationDto, @Req() req: Request) {
        return this.widget.start(key, dto, meta(req));
    }

    @Get(':key/conversation')
    @ApiHeader({ name: 'X-Widget-Token', required: true, description: 'Visitor conversation token returned when the conversation was started or resumed, in the form `<conversation_id>.<secret>`.' })
    @ApiParam({ name: 'key', description: 'Public embed key of the widget or live chat channel (starts with `wk_`).' })
    @ApiOperation({
        summary: 'Get the widget conversation',
        description: 'Returns the visitor conversation, without login: its status (`OPEN` or `RESOLVED`) and up to 200 public messages, oldest first. Internal notes and system messages are never included; team members appear by first name, and AI messages have `is_ai: true`. Pass `after` to fetch only newer messages. Marks the conversation as read by the customer. Answers `401` `widget_token_invalid` for a missing or wrong token.',
    })
    thread(@Param('key') key: string, @Headers('x-widget-token') token: string, @Query(new ZodValidationPipe(WidgetMessagesQuerySchema)) q: WidgetMessagesQuery, @Req() req: Request) {
        return this.widget.messages(key, token, q, meta(req));
    }

    @Post(':key/conversation/messages')
    @ApiHeader({ name: 'X-Widget-Token', required: true, description: 'Visitor conversation token returned when the conversation was started or resumed, in the form `<conversation_id>.<secret>`.' })
    @ApiParam({ name: 'key', description: 'Public embed key of the widget or live chat channel (starts with `wk_`).' })
    @ApiOperation({
        summary: 'Send a widget message',
        description: 'Adds a message from the visitor to the conversation, without login, and returns the updated thread. A resolved or pending conversation is reopened, and linked tickets register the customer reply. Publishes `support.conversation.customer_replied`. Rate limited to 20 messages per minute per IP and channel (`429` `rate_limited`). Answers `401` `widget_token_invalid`.',
    })
    post(@Param('key') key: string, @Headers('x-widget-token') token: string, @Body() dto: WidgetMessageDto, @Req() req: Request) {
        return this.widget.post(key, token, dto.body, meta(req));
    }

    @Post(':key/session')
    @ApiParam({ name: 'key', description: 'Public embed key of the widget or live chat channel (starts with `wk_`).' })
    @ApiOperation({
        summary: 'Resume a widget session',
        description: 'Returns the latest conversation of a verified logged-in user on this channel, with a token and the thread, so the same conversation opens on every device. Only identities verified with the channel identity secret can resume: unverified identities get `token: null, verified: false`, and a verified user without a conversation gets `token: null, verified: true`. Answers `401` `widget_identity_invalid` for a wrong `user_hash`.',
    })
    session(@Param('key') key: string, @Body() dto: WidgetIdentityRequestDto, @Req() req: Request) {
        return this.widget.session(key, dto.identity, meta(req));
    }

    @Post(':key/conversation/identity')
    @ApiHeader({ name: 'X-Widget-Token', required: true, description: 'Visitor conversation token returned when the conversation was started or resumed, in the form `<conversation_id>.<secret>`.' })
    @ApiParam({ name: 'key', description: 'Public embed key of the widget or live chat channel (starts with `wk_`).' })
    @ApiOperation({
        summary: 'Update the widget identity',
        description: [
            'Updates the name, email and attributes of the logged-in user on the open conversation, for example when your app calls identify again. An anonymous conversation is claimed by the user who logs in; for a verified user the response then carries a new `token` that replaces the old one and works on all their devices.',
            '',
            'Answers `403` `widget_identity_mismatch` when the conversation belongs to another user, `401` `widget_identity_invalid` for a wrong `user_hash` and `401` `widget_token_invalid` for a wrong token.',
        ].join('\n'),
    })
    identity(@Param('key') key: string, @Headers('x-widget-token') token: string, @Body() dto: WidgetIdentityRequestDto, @Req() req: Request) {
        return this.widget.updateIdentity(key, token, dto.identity, meta(req));
    }
}
