import { Body, Controller, Get, Headers, HttpCode, Logger, NotFoundException, Param, Post, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CommBounceType, CommDeliveryEventType, CommProviderKind, IntegrationProvider } from 'generated/prisma';
import { validateRequest } from 'twilio';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { decryptJson } from '@/shared/utils/crypto/secret-box.utils';
import { CommStatsService } from '../delivery/comm-stats.service';
import { CommDispatchService } from '../delivery/comm-dispatch.service';
import { CommProviderService } from '../delivery/comm-provider.service';
import { TopicsService } from '../topics/topics.service';
import { ComplianceService } from '../audience/compliance.service';

const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${title}</title>
<style>:root{color-scheme:light dark}body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:Canvas;color:CanvasText}
main{max-width:420px;padding:32px 24px;text-align:center}h1{font-size:20px;font-weight:600;margin:0 0 8px}p{opacity:.75;font-size:14px;line-height:1.5}
button{margin-top:16px;font:inherit;padding:10px 18px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer}
a{color:inherit}form.prefs{text-align:left;margin-top:16px}label.topic{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid color-mix(in srgb,CanvasText 15%,transparent);font-size:14px;cursor:pointer}
label.topic small{display:block;opacity:.7;font-size:12px;margin-top:2px}input[type=checkbox]{margin-top:3px;width:16px;height:16px}.row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}</style></head><body><main>${body}</main></body></html>`;

/** API clients may post JSON with `json: true` to get a JSON answer instead of the redirect. */
const wantsJson = (body: Record<string, unknown>) => body.json === true || body.json === 'true';

const RESEND_EVENTS: Record<string, CommDeliveryEventType> = {
    'email.sent': CommDeliveryEventType.SENT,
    'email.delivered': CommDeliveryEventType.DELIVERED,
    'email.delivery_delayed': CommDeliveryEventType.DEFERRED,
    'email.opened': CommDeliveryEventType.OPENED,
    'email.clicked': CommDeliveryEventType.CLICKED,
    'email.bounced': CommDeliveryEventType.BOUNCED,
    'email.complained': CommDeliveryEventType.COMPLAINED,
    'email.failed': CommDeliveryEventType.FAILED,
};

const TWILIO_EVENTS: Record<string, CommDeliveryEventType> = {
    sent: CommDeliveryEventType.SENT,
    delivered: CommDeliveryEventType.DELIVERED,
    undelivered: CommDeliveryEventType.FAILED,
    failed: CommDeliveryEventType.FAILED,
    read: CommDeliveryEventType.READ,
};

/**
 * Public endpoints of module 11 (no credential; explicitly unauthenticated by design): open pixel, click redirect,
 * unsubscribe page (+ RFC 8058 one-click), and provider delivery webhooks resolved by the connection's webhook_token
 * and verified with the organization's own signing secret.
 */
@ApiTags('Communications · Tracking')
@ApiExcludeController()
@Controller('communications')
export class TrackingController {
    private readonly logger = new Logger(TrackingController.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly stats: CommStatsService,
        private readonly dispatch: CommDispatchService,
        private readonly providers: CommProviderService,
        private readonly topics: TopicsService,
        private readonly compliance: ComplianceService,
    ) { }

    @ApiOperation({
        summary: 'Track an email open',
        description: 'Public, unauthenticated endpoint embedded in tracked emails as a 1x1 GIF. Records an `OPENED` delivery event for the message and always returns the image, even for unknown IDs. Responses are never cached.',
    })
    @ApiParam({ name: 'messageId', description: 'ID of the message that was opened (UUID).' })
    @Get('t/o/:messageId')
    async open(@Param('messageId') messageId: string, @Req() req: Request, @Res() res: Response) {
        if (/^[0-9a-f-]{36}$/i.test(messageId)) {
            await this.stats.record(messageId, { type: CommDeliveryEventType.OPENED, user_agent: req.headers['user-agent'] ?? null, ip_address: req.ip ?? null }).catch(() => undefined);
        }
        res.set({ 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, no-cache, must-revalidate, private', 'Content-Length': String(PIXEL.length) });
        res.end(PIXEL);
    }

    @ApiOperation({
        summary: 'Follow a tracked link',
        description: 'Public, unauthenticated redirect used by tracked links. Records a `CLICKED` delivery event for the message in `m` and updates the link click counters, then redirects (`302`) to the original URL. Unknown tokens get an HTML "link not found" page with status `404`.',
    })
    @ApiParam({ name: 'token', description: 'Token of the tracked link.' })
    @ApiQuery({ name: 'm', required: false, description: 'ID of the message the link was clicked in (UUID). Without it the redirect works but no click is recorded.', schema: { type: 'string' } })
    @Get('t/c/:token')
    async click(@Param('token') token: string, @Query('m') messageId: string | undefined, @Req() req: Request, @Res() res: Response) {
        const link = await this.prisma.commTrackedLink.findUnique({ where: { token } });
        if (!link) {
            res.status(404).type('html').send(page('Link not found', '<h1>Link not found</h1><p>This link is no longer available.</p>'));
            return;
        }
        let recorded = false;
        if (messageId && /^[0-9a-f-]{36}$/i.test(messageId)) {
            const message = await this.prisma.commMessage.findFirst({ where: { id: messageId, organization_id: link.organization_id, ...(link.campaign_id ? { campaign_id: link.campaign_id } : { id: link.message_id ?? messageId }) }, select: { id: true, first_clicked_at: true } });
            if (message) {
                recorded = await this.stats.record(message.id, { type: CommDeliveryEventType.CLICKED, tracked_link_id: link.id, url: link.original_url, user_agent: req.headers['user-agent'] ?? null, ip_address: req.ip ?? null }).catch(() => false);
                const priorClick = await this.prisma.commDeliveryEvent.count({ where: { message_id: message.id, tracked_link_id: link.id, type: CommDeliveryEventType.CLICKED } });
                await this.prisma.commTrackedLink.update({
                    where: { id: link.id },
                    data: { click_count: { increment: 1 }, last_clicked_at: new Date(), first_clicked_at: link.first_clicked_at ?? new Date(), ...(recorded && priorClick <= 1 && { unique_click_count: { increment: 1 } }) },
                });
            }
        }
        res.redirect(302, link.original_url);
    }

    private async unsubscribeTarget(token: string) {
        return this.prisma.commMessage.findUnique({ where: { unsubscribe_token: token }, select: { id: true, to_address: true, channel: true, unsubscribed_at: true, organization: { select: { display_name: true } } } });
    }

    @ApiOperation({
        summary: 'Show the unsubscribe page',
        description: 'Public, unauthenticated HTML page linked from the footer of campaign emails. Shows a confirmation button, or a confirmation that the address is already unsubscribed, and a link to the preference center. Unknown tokens get an "expired link" page with status `404`.',
    })
    @ApiParam({ name: 'token', description: 'Unsubscribe token of the message the recipient received.' })
    @Get('u/:token')
    async unsubscribePage(@Param('token') token: string, @Res() res: Response) {
        const target = await this.unsubscribeTarget(token);
        if (!target) {
            res.status(404).type('html').send(page('Link expired', '<h1>This link has expired</h1><p>Reply to the email to ask to be removed from the list.</p>'));
            return;
        }
        const org = target.organization.display_name.replace(/</g, '&lt;');
        if (target.unsubscribed_at) {
            res.type('html').send(page('Unsubscribed', `<h1>You are unsubscribed</h1><p>${target.to_address.replace(/</g, '&lt;')} will no longer receive marketing email from ${org}.</p>`));
            return;
        }
        res.type('html').send(page('Unsubscribe', `<h1>Unsubscribe from ${org}?</h1><p>${target.to_address.replace(/</g, '&lt;')} will stop receiving marketing messages. Service messages (invoices, contracts) still arrive.</p><form method="post"><button type="submit">Unsubscribe</button></form><p><a href="../p/${encodeURIComponent(token)}">Choose which emails you get instead</a></p>`));
    }

    @ApiOperation({
        summary: 'Unsubscribe a recipient',
        description: 'Public, unauthenticated endpoint used by the unsubscribe page and by RFC 8058 one-click unsubscribe (`List-Unsubscribe-Post`). Records an `UNSUBSCRIBED` event, which suppresses the address for marketing, and returns an HTML confirmation. Answers `404` `unsubscribe_token_invalid` for an unknown token.',
    })
    @ApiParam({ name: 'token', description: 'Unsubscribe token of the message the recipient received.' })
    @Post('u/:token')
    @HttpCode(200)
    async unsubscribe(@Param('token') token: string, @Res() res: Response) {
        const target = await this.unsubscribeTarget(token);
        if (!target) throw new NotFoundException({ message: 'Link expired', code: 'unsubscribe_token_invalid' });
        await this.stats.record(target.id, { type: CommDeliveryEventType.UNSUBSCRIBED, reason: 'Unsubscribe link' });
        res.type('html').send(page('Unsubscribed', `<h1>You are unsubscribed</h1><p>${target.to_address.replace(/</g, '&lt;')} will no longer receive marketing messages from ${target.organization.display_name.replace(/</g, '&lt;')}.</p>`));
    }

    /** Public preference center (11 "Customer Communication"): choose topics, or unsubscribe from everything. */
    @ApiOperation({
        summary: 'Show the preference center',
        description: 'Public, unauthenticated HTML page where a recipient picks the topics they want, or unsubscribes from everything. Topic choices are available when the message was sent to a CRM contact. Unknown tokens get an "expired link" page with status `404`.',
    })
    @ApiParam({ name: 'token', description: 'Unsubscribe token of any message the recipient received.' })
    @ApiQuery({ name: 'saved', required: false, description: 'Set to `1` to show the "preferences saved" notice.', schema: { type: 'string' } })
    @Get('p/:token')
    async preferencesPage(@Param('token') token: string, @Query('saved') saved: string | undefined, @Res() res: Response) {
        const view = await this.topics.preferenceCenter(token);
        if (!view) {
            res.status(404).type('html').send(page('Link expired', '<h1>This link has expired</h1><p>Open the preferences link in a more recent message.</p>'));
            return;
        }
        const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
        const org = esc(view.organization_name);
        const topics = view.topics
            .map((t) => `<label class="topic"><input type="checkbox" name="topic" value="${t.id}" ${t.subscribed && !view.unsubscribed ? 'checked' : ''}/><span>${esc(t.name)}${t.description ? `<small>${esc(t.description)}</small>` : ''}</span></label>`)
            .join('');
        const notice = saved === '1' ? '<p role="status"><strong>Your preferences were saved.</strong></p>' : view.unsubscribed ? '<p role="status">You are currently unsubscribed from all marketing messages. Pick topics below to subscribe again.</p>' : '';
        res.type('html').send(page('Email preferences', `<h1>Your ${view.channel === 'SMS' ? 'SMS' : 'email'} preferences</h1><p>${esc(view.address)} · ${org}</p>${notice}
<form class="prefs" method="post">${topics || '<p>There are no topics to choose from.</p>'}
<div class="row">${topics ? '<button type="submit" name="action" value="save">Save preferences</button>' : ''}<button type="submit" name="action" value="unsubscribe_all">Unsubscribe from all</button></div></form>`));
    }

    @ApiOperation({
        summary: 'Save preference center choices',
        description: 'Public, unauthenticated form target of the preference center. Send the chosen topic IDs in `topic` (or `topic_ids`); topics not sent are unsubscribed. `action=unsubscribe_all` (or `unsubscribe_all: true`) unsubscribes the address from all marketing. Choosing a topic again lifts an earlier global unsubscribe. Redirects (`303`) back to the page, or returns the result as JSON when the body has `json: true`. Answers `404` `preference_token_invalid` for an unknown token and `400` `preference_no_contact` when topics are sent for an address without a CRM contact.',
    })
    @ApiParam({ name: 'token', description: 'Unsubscribe token of any message the recipient received.' })
    @Post('p/:token')
    @HttpCode(200)
    async savePreferences(@Param('token') token: string, @Body() body: Record<string, unknown>, @Res() res: Response) {
        const raw = body.topic ?? body.topic_ids ?? [];
        const ids = (Array.isArray(raw) ? raw : [raw]).map(String).filter((v) => /^[0-9a-f-]{36}$/i.test(v));
        const result = await this.topics.savePreferences(token, { topic_ids: ids, unsubscribe_all: body.action === 'unsubscribe_all' || body.unsubscribe_all === true });
        if (wantsJson(body)) {
            res.json(result);
            return;
        }
        res.redirect(303, `${encodeURIComponent(token)}?saved=1`);
    }

    /** Double opt-in (11 "Recipients"): a page with a button, so link scanners that open the URL never confirm by themselves. */
    @ApiOperation({
        summary: 'Show the double opt-in confirmation page',
        description: 'Public, unauthenticated HTML page linked from the double opt-in email or SMS. Shows a confirmation button, or says the subscription is already confirmed. Unknown or expired tokens get an "expired link" page with status `404` or `410`.',
    })
    @ApiParam({ name: 'token', description: 'Confirmation token of the consent.' })
    @Get('confirm/:token')
    async confirmPage(@Param('token') token: string, @Res() res: Response) {
        const target = await this.compliance.confirmationTarget(token);
        if (!target) {
            res.status(404).type('html').send(page('Link expired', '<h1>This link has expired</h1><p>Ask to be subscribed again to get a new confirmation link.</p>'));
            return;
        }
        const org = target.organization.display_name.replace(/</g, '&lt;');
        if (target.confirmation_expires_at && target.confirmation_expires_at < new Date()) {
            res.status(410).type('html').send(page('Link expired', `<h1>This link has expired</h1><p>Ask ${org} to subscribe you again to get a new confirmation link.</p>`));
            return;
        }
        res.type('html').send(page('Confirm your subscription', `<h1>Confirm your subscription</h1><p>Confirm that you want to receive ${target.channel === 'SMS' ? 'text messages' : 'emails'} from ${org}.</p><form method="post"><button type="submit">Confirm</button></form>`));
    }

    @ApiOperation({
        summary: 'Confirm a double opt-in',
        description: 'Public, unauthenticated form target of the confirmation page. The consent becomes `OPTED_IN` (with `confirmed_at` and the IP address and user agent added to its evidence), unsubscribe suppressions of the address are lifted, and `communications.consent.updated` is emitted. Returns an HTML confirmation, or JSON when the body has `json: true`. Answers `404` `consent_confirmation_invalid` for an unknown token and `410` `consent_confirmation_expired` after 7 days.',
    })
    @ApiParam({ name: 'token', description: 'Confirmation token of the consent.' })
    @Post('confirm/:token')
    @HttpCode(200)
    async confirm(@Param('token') token: string, @Body() body: Record<string, unknown>, @Req() req: Request, @Res() res: Response) {
        const consent = await this.compliance.confirm(token, { ip: req.ip ?? null, user_agent: req.headers['user-agent'] ?? null });
        if (wantsJson(body ?? {})) {
            res.json({ confirmed: consent.status === 'OPTED_IN', channel: consent.channel });
            return;
        }
        res.type('html').send(page('Subscription confirmed', '<h1>You are subscribed</h1><p>Thank you for confirming. You can unsubscribe at any time from the link in our messages.</p>'));
    }

    private async connectionForToken(token: string, provider: IntegrationProvider) {
        const conn = await this.prisma.integrationConnection.findUnique({ where: { webhook_token: token } });
        if (!conn || conn.provider !== provider) throw new NotFoundException();
        let secrets: Record<string, string> = {};
        try {
            secrets = conn.secret_ciphertext ? decryptJson(conn.secret_ciphertext) : {};
        } catch {
            /* undecryptable: treated as missing */
        }
        return { conn, secrets };
    }

    /** Resend delivery webhooks (svix-signed with the connection's webhook signing secret). */
    @ApiOperation({
        summary: 'Receive Resend delivery events',
        description: 'Webhook receiver for Resend delivery events (delivered, delayed, opened, clicked, bounced, complained, failed). Configure its URL in Resend with the signing secret saved on the Resend connection; requests are verified with the Svix signature headers. Bounces and complaints update the suppression list. Answers `401` `webhook_secret_missing` or `webhook_signature_invalid`, and `404` for an unknown connection token. Events for unknown messages are acknowledged with `ignored: true`.',
    })
    @ApiParam({ name: 'token', description: 'Webhook token of the Resend integration connection.' })
    @Post('webhooks/resend/:token')
    @HttpCode(200)
    async resendWebhook(@Param('token') token: string, @Req() req: Request & { rawBody?: Buffer }, @Headers() headers: Record<string, string>, @Body() body: Record<string, unknown>) {
        const { conn, secrets } = await this.connectionForToken(token, IntegrationProvider.RESEND);
        const id = headers['svix-id'];
        // The path token alone is not enough outside local development: a signing secret is required (svix, 5-minute tolerance).
        if (!secrets.webhook_secret && process.env.NODE_ENV !== 'local') throw new UnauthorizedException({ message: 'Add the webhook signing secret to the Resend connection', code: 'webhook_secret_missing' });
        if (secrets.webhook_secret) {
            try {
                this.providers.verifyResendWebhook(secrets.webhook_secret, req.rawBody?.toString('utf8') ?? JSON.stringify(body), { id, timestamp: headers['svix-timestamp'], signature: headers['svix-signature'] });
            } catch {
                throw new UnauthorizedException({ message: 'Invalid webhook signature', code: 'webhook_signature_invalid' });
            }
        }
        const type = RESEND_EVENTS[String(body.type)];
        const data = (body.data ?? {}) as Record<string, unknown>;
        const providerMessageId = data.email_id as string | undefined;
        if (!type || !providerMessageId) return { received: true, ignored: true };
        const message = await this.prisma.commMessage.findFirst({ where: { organization_id: conn.organization_id, provider: CommProviderKind.RESEND, provider_message_id: providerMessageId }, select: { id: true } });
        if (!message) return { received: true, ignored: true };
        const bounce = (data.bounce ?? {}) as Record<string, string>;
        const click = (data.click ?? {}) as Record<string, string>;
        if (type !== CommDeliveryEventType.SENT) {
            await this.stats.record(message.id, {
                type,
                occurred_at: body.created_at ? new Date(String(body.created_at)) : undefined,
                provider: CommProviderKind.RESEND,
                provider_event_id: id ?? `${providerMessageId}:${body.type}:${body.created_at}`,
                url: click.link ?? null,
                user_agent: click.userAgent ?? null,
                ip_address: click.ipAddress ?? null,
                bounce_type: type === CommDeliveryEventType.BOUNCED ? (/transient|soft/i.test(bounce.type ?? '') ? CommBounceType.SOFT : CommBounceType.HARD) : null,
                reason: bounce.message ?? (data.failed as Record<string, string> | undefined)?.reason ?? null,
                payload: { type: body.type },
            });
        }
        return { received: true };
    }

    /** Twilio status callbacks (X-Twilio-Signature validated with the connection's auth token). */
    @ApiOperation({
        summary: 'Receive Twilio status callbacks',
        description: 'Status callback receiver for Twilio SMS (delivered, undelivered, failed, read). Requests are verified with the `X-Twilio-Signature` header and the auth token of the Twilio connection. Answers `401` `webhook_secret_missing` or `webhook_signature_invalid`, and `404` for an unknown connection token. Unknown statuses or messages are acknowledged without changes.',
    })
    @ApiParam({ name: 'token', description: 'Webhook token of the Twilio integration connection.' })
    @Post('webhooks/twilio/:token')
    @HttpCode(200)
    async twilioWebhook(@Param('token') token: string, @Headers('x-twilio-signature') signature: string | undefined, @Req() req: Request, @Body() body: Record<string, string>) {
        const { conn, secrets } = await this.connectionForToken(token, IntegrationProvider.TWILIO);
        if (!secrets.auth_token) throw new UnauthorizedException({ message: 'The Twilio connection has no auth token', code: 'webhook_secret_missing' });
        const url = `${this.dispatch.apiBase}${req.originalUrl}`;
        if (!signature || !validateRequest(secrets.auth_token, signature, url, body)) throw new UnauthorizedException({ message: 'Invalid webhook signature', code: 'webhook_signature_invalid' });
        const type = TWILIO_EVENTS[String(body.MessageStatus ?? '').toLowerCase()];
        if (!type || !body.MessageSid) return { received: true, ignored: true };
        const message = await this.prisma.commMessage.findFirst({ where: { organization_id: conn.organization_id, provider: CommProviderKind.TWILIO, provider_message_id: body.MessageSid }, select: { id: true } });
        if (!message || type === CommDeliveryEventType.SENT) return { received: true };
        await this.stats.record(message.id, {
            type,
            provider: CommProviderKind.TWILIO,
            provider_event_id: `${body.MessageSid}:${body.MessageStatus}`,
            reason: body.ErrorCode ? `Twilio error ${body.ErrorCode}` : null,
            payload: { status: body.MessageStatus, error_code: body.ErrorCode ?? null },
        });
        return { received: true };
    }
}
