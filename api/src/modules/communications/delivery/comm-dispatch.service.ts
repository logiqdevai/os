import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommChannel, CommDeliveryEventType, CommMessageKind, CommMessageStatus, CommRecipientStatus, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { normalizeAddress, randomToken, smsSegments } from '../common/comm.utils';
import { CommProviderService } from './comm-provider.service';
import { ProviderError } from '@/integrations/notifications/email/email-delivery';
import { CommStatsService } from './comm-stats.service';
import { CommQueueService } from './comm-queue.service';
import { quietHoursEnd } from './send-policy.utils';
import { BlockReason } from './interfaces/comm-dispatch.interface';
import { apiBaseUrl } from '@/shared/config/app-urls';
import { EmailBrandingService } from '@/shared/email/email-branding.service';
import { renderEmail } from '@/shared/email/email-layout';

const MAX_ATTEMPTS = 3;

/** Email threading headers a module may set on a message before dispatch (e.g. 13 Support replies): provider_metadata.headers. */
const THREADING_HEADERS = ['Message-ID', 'In-Reply-To', 'References'];
function threadingMeta(meta: Prisma.JsonValue | null): { headers?: Record<string, string> } {
    const headers = meta && typeof meta === 'object' && !Array.isArray(meta) ? (meta as Record<string, unknown>).headers : null;
    if (!headers || typeof headers !== 'object') return {};
    const out: Record<string, string> = {};
    for (const h of THREADING_HEADERS) {
        const v = (headers as Record<string, unknown>)[h];
        if (typeof v === 'string' && v.length <= 2000 && !/[\r\n]/.test(v)) out[h] = v;
    }
    return Object.keys(out).length ? { headers: out } : {};
}
const threadingHeaders = (meta: Prisma.JsonValue | null) => threadingMeta(meta).headers ?? {};

const WEEK_MS = 7 * 86_400_000;

/**
 * Sends one CommMessage through the organization's provider. Consent and suppression are enforced HERE, server-side,
 * on every send (11 "Recipients"): REST, MCP, campaigns, automation and module sends all end in this method. So is the
 * organization's marketing send policy (CommSettings): campaign messages wait out the quiet hours and are skipped once the
 * recipient reached the weekly cap. Transactional, notification and test messages are never delayed or capped.
 */
@Injectable()
export class CommDispatchService {
    private readonly logger = new Logger(CommDispatchService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly providers: CommProviderService,
        private readonly stats: CommStatsService,
        private readonly config: ConfigService,
        private readonly queue: CommQueueService,
        private readonly branding: EmailBrandingService,
    ) { }

    get apiBase() {
        return apiBaseUrl(this.config);
    }

    unsubscribeUrl(token: string) {
        return `${this.apiBase}/communications/u/${token}`;
    }

    /** Public preference center (topics) for the recipient of a message. */
    preferencesUrl(token: string) {
        return `${this.apiBase}/communications/p/${token}`;
    }

    /** Topic subscription (11 preference center): an explicit choice wins, otherwise the topic default. */
    async topicAllows(topicId: string, contactId: string) {
        const [topic, sub] = await Promise.all([
            this.prisma.commTopic.findUnique({ where: { id: topicId }, select: { default_opt_in: true, archived_at: true } }),
            this.prisma.commTopicSubscription.findUnique({ where: { contact_id_topic_id: { contact_id: contactId, topic_id: topicId } }, select: { status: true } }),
        ]);
        return sub ? sub.status === 'OPTED_IN' : !!topic?.default_opt_in;
    }

    /** Active suppression for an address (marketing sends are blocked by every entry; transactional only by blocks_transactional). */
    async findSuppression(organizationId: string, channel: CommChannel, address: string, transactional: boolean) {
        const normalized = normalizeAddress(channel, address);
        if (!normalized) return null;
        return this.prisma.commSuppression.findFirst({
            where: {
                organization_id: organizationId,
                channel,
                address: normalized,
                removed_at: null,
                OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }],
                ...(transactional ? { blocks_transactional: true } : {}),
            },
            select: { id: true, reason: true },
        });
    }

    async hasConsent(contactId: string, channel: CommChannel) {
        const consent = await this.prisma.commConsent.findUnique({ where: { contact_id_channel: { contact_id: contactId, channel } }, select: { status: true } });
        return consent?.status === 'OPTED_IN';
    }

    /**
     * Weekly marketing cap (CommSettings.max_marketing_per_week): campaign messages the recipient (the CRM contact on any channel,
     * else the address) was sent in the last 7 days, not counting this one and test sends.
     */
    async marketingSentThisWeek(message: { id: string; organization_id: string; channel: CommChannel; to_address: string; recipient_contact_id: string | null }) {
        return this.prisma.commMessage.count({
            where: {
                organization_id: message.organization_id,
                id: { not: message.id },
                kind: CommMessageKind.CAMPAIGN,
                is_test: false,
                sent_at: { gte: new Date(Date.now() - WEEK_MS) },
                ...(message.recipient_contact_id ? { recipient_contact_id: message.recipient_contact_id } : { channel: message.channel, to_address: message.to_address }),
            },
        });
    }

    /** Why this message may not be sent, or null. */
    async blockReason(message: { id: string; organization_id: string; channel: CommChannel; kind: CommMessageKind; to_address: string; recipient_contact_id: string | null; campaign_id: string | null; is_test: boolean }, maxPerWeek: number | null = null): Promise<{ code: BlockReason; detail: string } | null> {
        if (!normalizeAddress(message.channel, message.to_address)) {
            return { code: 'invalid_address', detail: message.channel === CommChannel.EMAIL ? 'Invalid email address' : 'Invalid phone number (use E.164, e.g. +306912345678)' };
        }
        const transactional = message.kind === CommMessageKind.TRANSACTIONAL || message.kind === CommMessageKind.NOTIFICATION;
        const suppression = await this.findSuppression(message.organization_id, message.channel, message.to_address, transactional);
        if (suppression) return { code: 'suppressed', detail: `Address is on the suppression list (${suppression.reason.toLowerCase().replace(/_/g, ' ')})` };
        if (message.kind === CommMessageKind.CAMPAIGN && message.campaign_id && message.recipient_contact_id) {
            const campaign = await this.prisma.campaign.findUnique({ where: { id: message.campaign_id }, select: { require_consent: true, topic_id: true } });
            if (campaign?.require_consent && !(await this.hasConsent(message.recipient_contact_id, message.channel))) {
                return { code: 'no_consent', detail: 'Contact has not opted in on this channel' };
            }
            if (campaign?.topic_id && !(await this.topicAllows(campaign.topic_id, message.recipient_contact_id))) {
                return { code: 'topic_unsubscribed', detail: 'Contact is not subscribed to the topic of this campaign' };
            }
        }
        if (message.kind === CommMessageKind.CAMPAIGN && !message.is_test && maxPerWeek && (await this.marketingSentThisWeek(message)) >= maxPerWeek) {
            return { code: 'frequency_capped', detail: `Recipient already got ${maxPerWeek} marketing message${maxPerWeek === 1 ? '' : 's'} this week (weekly cap)` };
        }
        return null;
    }

    /**
     * Claim and send a message. Safe to call concurrently: the QUEUED/SCHEDULED → SENDING transition is the lock.
     * Never throws; failures are written to the message, and a retryable failure is queued again with backoff.
     */
    async dispatch(messageId: string): Promise<CommMessageStatus> {
        const claimed = await this.prisma.commMessage.updateMany({
            where: { id: messageId, status: { in: [CommMessageStatus.QUEUED, CommMessageStatus.SCHEDULED] }, deleted_at: null },
            data: { status: CommMessageStatus.SENDING, attempt_count: { increment: 1 } },
        });
        if (!claimed.count) {
            const current = await this.prisma.commMessage.findUnique({ where: { id: messageId }, select: { status: true } });
            return current?.status ?? CommMessageStatus.FAILED;
        }
        const message = await this.prisma.commMessage.findUnique({
            where: { id: messageId },
            include: { sender_identity: { select: { address: true, display_name: true, reply_to_address: true, status: true } } },
        });
        if (!message) return CommMessageStatus.FAILED;

        try {
            const marketing = message.kind === CommMessageKind.CAMPAIGN && !message.is_test;
            const policy = marketing
                ? await this.prisma.commSettings.findUnique({ where: { organization_id: message.organization_id }, select: { quiet_hours_start: true, quiet_hours_end: true, default_timezone: true, max_marketing_per_week: true } })
                : null;
            // Quiet hours: wait until they end (in the recipient's time zone when the campaign sends in it, else the organization's).
            const resumeAt = policy ? quietHoursEnd(new Date(), policy.quiet_hours_start, policy.quiet_hours_end, message.schedule_timezone ?? policy.default_timezone) : null;
            if (resumeAt) return this.defer(message, resumeAt);

            const blocked = await this.blockReason(message, policy?.max_marketing_per_week ?? null);
            if (blocked) {
                await this.prisma.commMessage.update({ where: { id: message.id }, data: { status: CommMessageStatus.CANCELLED, cancelled_at: new Date(), failure_reason: blocked.detail } });
                await this.prisma.commMessageRecipient.updateMany({ where: { message_id: message.id }, data: { status: CommRecipientStatus.EXCLUDED, failure_reason: blocked.detail } });
                await this.prisma.campaignRecipient.updateMany({ where: { message_id: message.id }, data: { status: CommRecipientStatus.EXCLUDED, exclusion_reason: blocked.code } });
                if (message.campaign_id) await this.prisma.campaign.update({ where: { id: message.campaign_id }, data: { excluded_count: { increment: 1 } } }).catch(() => undefined);
                return CommMessageStatus.CANCELLED;
            }

            const provider = await this.providers.resolve(message.organization_id, message.channel, message.branch_id);
            if (!provider) return this.fail(message, this.providers.noProviderReason(message.channel), true);

            let providerMessageId: string | null = null;
            let segments: number | null = null;
            if (message.channel === CommChannel.EMAIL) {
                const fromAddress = message.from_address ?? message.sender_identity?.address ?? provider.config.default_from ?? null;
                if (!fromAddress) return this.fail(message, 'No sender address. Add a verified sender identity in Campaigns → Senders, or set the from address on the email connection in Admin → Integrations.', true);
                const fromName = message.from_name ?? message.sender_identity?.display_name ?? null;
                const from = fromAddress.includes('<') || !fromName ? fromAddress : `${fromName} <${fromAddress}>`;
                const html = message.body_html ? await this.prepareHtml(message, fromAddress) : null;
                const headers: Record<string, string> = { 'X-Entity-Ref-ID': message.id, ...threadingHeaders(message.provider_metadata) };
                if (message.unsubscribe_token) {
                    headers['List-Unsubscribe'] = `<${this.unsubscribeUrl(message.unsubscribe_token)}>`;
                    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
                }
                // Cc recipients (e.g. people on a support email thread), minus suppressed addresses.
                const ccRows = await this.prisma.commMessageRecipient.findMany({ where: { message_id: message.id, role: 'CC' }, select: { id: true, address: true } });
                const cc: string[] = [];
                for (const r of ccRows) {
                    if (await this.findSuppression(message.organization_id, message.channel, r.address, true)) {
                        await this.prisma.commMessageRecipient.update({ where: { id: r.id }, data: { status: CommRecipientStatus.EXCLUDED, failure_reason: 'Address is on the suppression list' } });
                    } else cc.push(r.address);
                }
                const res = await this.providers.sendEmail(provider, {
                    from,
                    to: message.to_name ? `${message.to_name.replace(/[<>"]/g, '')} <${message.to_address}>` : message.to_address,
                    cc,
                    subject: message.subject ?? '(no subject)',
                    html,
                    text: message.body_text,
                    reply_to: message.reply_to_address ?? message.sender_identity?.reply_to_address ?? null,
                    headers,
                    tags: [{ name: 'message_id', value: message.id.replace(/-/g, '_') }],
                });
                providerMessageId = res.provider_message_id;
            } else {
                let body = message.body_text ?? '';
                if (message.kind === CommMessageKind.CAMPAIGN && !/\bSTOP\b/i.test(body)) body = `${body}\nReply STOP to opt out.`;
                segments = smsSegments(body);
                const res = await this.providers.sendSms(provider, {
                    to: message.to_address,
                    body,
                    from: message.from_address ?? message.sender_identity?.address ?? null,
                    status_callback: provider.webhook_token ? `${this.apiBase}/communications/webhooks/twilio/${provider.webhook_token}` : null,
                });
                providerMessageId = res.provider_message_id;
            }

            const now = new Date();
            await this.prisma.commMessage.update({
                where: { id: message.id },
                data: {
                    status: CommMessageStatus.SENT,
                    sent_at: now,
                    provider: provider.provider,
                    provider_message_id: providerMessageId,
                    last_error: null,
                    next_attempt_at: null,
                    sms_segment_count: segments,
                    provider_metadata: { ...threadingMeta(message.provider_metadata), connection_id: provider.connection_id } as Prisma.InputJsonValue,
                },
            });
            await this.prisma.commMessageRecipient.updateMany({ where: { message_id: message.id, status: { in: [CommRecipientStatus.PENDING, CommRecipientStatus.QUEUED] } }, data: { status: CommRecipientStatus.SENT } });
            await this.prisma.campaignRecipient.updateMany({ where: { message_id: message.id }, data: { status: CommRecipientStatus.SENT, sent_at: now } });
            await this.prisma.commDeliveryEvent.create({ data: { organization_id: message.organization_id, message_id: message.id, type: CommDeliveryEventType.SENT, occurred_at: now, provider: provider.provider } });
            if (!message.is_test) {
                await this.stats.bumpDaily(message.organization_id, message.channel, message.kind, message.campaign_id, { sent_count: 1 }, now);
                await this.stats.bumpCampaign(message.campaign_id, { sent_count: 1 });
                if (message.campaign_run_id) await this.prisma.campaignRun.update({ where: { id: message.campaign_run_id }, data: { sent_count: { increment: 1 } } }).catch(() => undefined);
            }
            if (message.thread_id) await this.prisma.commThread.update({ where: { id: message.thread_id }, data: { last_message_at: now, message_count: { increment: 1 } } }).catch(() => undefined);
            if (message.template_id) await this.prisma.commTemplate.update({ where: { id: message.template_id }, data: { usage_count: { increment: 1 }, last_used_at: now } }).catch(() => undefined);
            return CommMessageStatus.SENT;
        } catch (error) {
            const permanent = error instanceof ProviderError ? error.permanent : false;
            const reason = (error as Error).message ?? 'Send failed';
            if (!(error instanceof ProviderError)) this.logger.error(`dispatch ${message.id} failed: ${reason}`);
            return this.fail(message, reason, permanent);
        }
    }

    /** Put a claimed message back in the queue until `at`, without using up an attempt (quiet hours). */
    private async defer(message: { id: string }, at: Date): Promise<CommMessageStatus> {
        const row = await this.prisma.commMessage.update({
            where: { id: message.id },
            data: { status: CommMessageStatus.QUEUED, attempt_count: { decrement: 1 }, next_attempt_at: at },
            select: { id: true, attempt_count: true, scheduled_at: true, next_attempt_at: true },
        });
        // If Redis is unreachable, the sweep picks the message up once it is due.
        await this.queue.enqueueMessage(row).catch((e) => this.logger.warn(`deferred ${message.id} not queued: ${(e as Error).message}`));
        return CommMessageStatus.QUEUED;
    }

    private async fail(message: { id: string; attempt_count: number; campaign_run_id: string | null }, reason: string, permanent: boolean): Promise<CommMessageStatus> {
        // attempt_count was already incremented when the message was claimed.
        const attempts = message.attempt_count;
        if (!permanent && attempts < MAX_ATTEMPTS) {
            const retry = await this.prisma.commMessage.update({
                where: { id: message.id },
                data: { status: CommMessageStatus.QUEUED, last_error: reason.slice(0, 1000), next_attempt_at: new Date(Date.now() + 2 ** attempts * 60_000) },
                select: { id: true, attempt_count: true, scheduled_at: true, next_attempt_at: true },
            });
            // The retry runs as a delayed job; if Redis is unreachable the sweep picks the message up later.
            await this.queue.enqueueMessage(retry).catch((e) => this.logger.warn(`retry of ${message.id} not queued: ${(e as Error).message}`));
            return CommMessageStatus.QUEUED;
        }
        await this.prisma.commMessage.update({ where: { id: message.id }, data: { last_error: reason.slice(0, 1000) } });
        await this.stats.record(message.id, { type: CommDeliveryEventType.FAILED, reason });
        if (message.campaign_run_id) await this.prisma.campaignRun.update({ where: { id: message.campaign_run_id }, data: { failed_count: { increment: 1 } } }).catch(() => undefined);
        return CommMessageStatus.FAILED;
    }

    /**
     * Base URL of tracked links and the open pixel: the verified tracking domain of the sending domain (a CNAME to the API host,
     * CommSenderDomain.tracking_domain_verified_at), else the API domain.
     */
    async trackingBase(organizationId: string, fromAddress: string | null) {
        const domain = fromAddress?.replace(/^.*<|>.*$/g, '').split('@')[1]?.trim().toLowerCase();
        if (domain) {
            const row = await this.prisma.commSenderDomain.findFirst({
                where: { organization_id: organizationId, domain, tracking_domain: { not: null }, tracking_domain_verified_at: { not: null } },
                select: { tracking_domain: true },
            });
            if (row?.tracking_domain) {
                // Same path as the API (when API_URL has one), on the tracking host.
                let path = '';
                try { path = new URL(this.apiBase).pathname.replace(/\/+$/, ''); } catch { /* API_URL without a path */ }
                return `https://${row.tracking_domain}${path}`;
            }
        }
        return this.apiBase;
    }

    /** Rewrite links for click tracking, add the open pixel and the marketing footer. */
    private async prepareHtml(message: { id: string; organization_id: string; branch_id: string | null; campaign_id: string | null; template_id: string | null; language: string | null; preheader: string | null; kind: CommMessageKind; body_html: string | null; tracking_enabled: boolean; unsubscribe_token: string | null; is_test: boolean }, fromAddress: string | null) {
        let html = message.body_html ?? '';
        // Template content marked "use branded layout" (a fragment, not a whole document) goes into the shared email layout.
        const branded = !!message.template_id && !/<html[\s>]/i.test(html)
            && !!(await this.prisma.commTemplate.findUnique({ where: { id: message.template_id }, select: { use_branded_layout: true } }))?.use_branded_layout;
        if (message.unsubscribe_token && message.kind === CommMessageKind.CAMPAIGN) {
            const url = this.unsubscribeUrl(message.unsubscribe_token);
            if (!html.includes(url)) {
                const settings = await this.prisma.commSettings.findUnique({ where: { organization_id: message.organization_id }, select: { footer_address: true } });
                const prefs = this.preferencesUrl(message.unsubscribe_token);
                const footer = `<p style="margin-top:32px;font-size:12px;color:#6b7280">${settings?.footer_address ? `${settings.footer_address.replace(/</g, '&lt;')}<br/>` : ''}You receive this email because you subscribed to our updates. <a href="${prefs}" style="color:#6b7280">Manage preferences</a> · <a href="${url}" style="color:#6b7280">Unsubscribe</a></p>`;
                html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${footer}</body>`) : `${html}${footer}`;
            }
        }
        if (branded) {
            const org = await this.branding.forOrganization(message.organization_id, message.branch_id);
            html = renderEmail(org.branding, message.language ?? org.language, { preheader: message.preheader, paragraphs: [], html }).html;
        }
        if (!message.tracking_enabled || message.is_test) return html;
        const base = await this.trackingBase(message.organization_id, fromAddress);
        const urls = new Set<string>();
        for (const m of html.matchAll(/href="(https?:\/\/[^"]+)"/gi)) {
            if (!m[1].startsWith(`${this.apiBase}/communications/`) && !m[1].startsWith(`${base}/communications/`)) urls.add(m[1]);
        }
        const tokens = new Map<string, string>();
        for (const url of urls) {
            const existing = await this.prisma.commTrackedLink.findFirst({
                where: message.campaign_id ? { campaign_id: message.campaign_id, original_url: url } : { message_id: message.id, original_url: url },
                select: { token: true },
            });
            const token = existing?.token ?? (await this.prisma.commTrackedLink.create({
                data: { organization_id: message.organization_id, campaign_id: message.campaign_id, message_id: message.campaign_id ? null : message.id, token: randomToken(12), original_url: url },
                select: { token: true },
            })).token;
            tokens.set(url, token);
        }
        html = html.replace(/href="(https?:\/\/[^"]+)"/gi, (full, url: string) => {
            const token = tokens.get(url);
            return token ? `href="${base}/communications/t/c/${token}?m=${message.id}"` : full;
        });
        const pixel = `<img src="${base}/communications/t/o/${message.id}" width="1" height="1" alt="" style="display:none" />`;
        return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${pixel}</body>`) : `${html}${pixel}`;
    }
}
