import { BadRequestException, GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { CommChannel, CommConsentSource, CommConsentStatus, CommMessageKind, CommMessageSource, CommMessageStatus, CommSenderIdentityStatus, CommSuppressionReason, ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { orderBy, paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { normalizeAddress, notFound, randomToken } from '../common/comm.utils';
import { CommDispatchService } from '../delivery/comm-dispatch.service';
import { systemContext } from '@/shared/authorization/utils/system-context.utils';
import { ConsentQuery, CreateSuppressionDto, SetConsentDto, SuppressionQuery } from './dto/audience.dto';
import { withServiceAccountNames } from '@/shared/audit/audit-actors.utils';
import { EmailBrandingService } from '@/shared/email/email-branding.service';
import { renderEmail } from '@/shared/email/email-layout';

/** Days a double opt-in confirmation link stays valid. */
const CONFIRM_DAYS = 7;

/**
 * Consent per contact and channel, and the suppression list (11 "Recipients"). With double opt-in (CommSettings.double_opt_in_default,
 * on by default) a new opt-in is PENDING_DOUBLE_OPT_IN until the contact confirms it from the link sent to them; only confirmed
 * (OPTED_IN) consents count for consent-requiring campaigns.
 */
@Injectable()
export class ComplianceService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly dispatch: CommDispatchService,
        private readonly branding: EmailBrandingService,
    ) { }

    // ------------------------------------------------------------------ consent

    async consents(ctx: OrgContext, query: ConsentQuery) {
        const where: Prisma.CommConsentWhereInput = {
            organization_id: ctx.organization_id,
            ...(query.channel && { channel: query.channel }),
            ...(query.status && { status: query.status }),
            ...(query.source && { source: query.source }),
            ...(query.search && { contact: { OR: [{ first_name: { contains: query.search, mode: 'insensitive' } }, { last_name: { contains: query.search, mode: 'insensitive' } }, { email: { contains: query.search, mode: 'insensitive' } }] } }),
        };
        const [items, total] = await Promise.all([
            this.prisma.commConsent.findMany({
                where,
                ...skipTake(query),
                orderBy: orderBy(query, ['updated_at', 'consented_at', 'created_at'], 'updated_at'),
                include: { contact: { select: { id: true, first_name: true, last_name: true, email: true, mobile: true, company: { select: { id: true, name: true } } } } },
            }),
            this.prisma.commConsent.count({ where }),
        ]);
        return paginate(items, total, query);
    }

    async contactConsents(ctx: OrgContext, contactId: string) {
        const contact = await this.prisma.crmContact.findFirst({ where: { id: contactId, organization_id: ctx.organization_id }, select: { id: true, first_name: true, last_name: true, email: true, mobile: true } });
        if (!contact) throw notFound('Contact', 'contact_not_found');
        const [consents, history] = await Promise.all([
            this.prisma.commConsent.findMany({ where: { contact_id: contactId } }),
            this.prisma.auditEvent.findMany({
                where: { organization_id: ctx.organization_id, resource_type: 'comm_consent', resource_id: contactId },
                orderBy: { created_at: 'desc' },
                take: 50,
                select: { id: true, channel: true, mcp_client_name: true, actor_service_account_id: true, event_type: true, metadata: true, created_at: true, actor_type: true, actor_user_id: true },
            }).then((rows) => withServiceAccountNames(this.prisma, ctx.organization_id, rows)),
        ]);
        return { contact, consents, history };
    }

    async setConsent(ctx: OrgContext, contactId: string, channel: CommChannel, dto: SetConsentDto) {
        if (!Object.values(CommChannel).includes(channel)) throw new BadRequestException({ message: 'Unknown channel', code: 'invalid_channel' });
        const contact = await this.prisma.crmContact.findFirst({ where: { id: contactId, organization_id: ctx.organization_id }, select: { id: true, email: true, mobile: true, phone: true } });
        if (!contact) throw notFound('Contact', 'contact_not_found');
        const before = await this.prisma.commConsent.findUnique({ where: { contact_id_channel: { contact_id: contactId, channel } } });
        const now = new Date();
        const address = normalizeAddress(channel, channel === CommChannel.EMAIL ? contact.email : contact.mobile ?? contact.phone);
        // Double opt-in: a new opt-in waits for the contact's confirmation (an existing OPTED_IN stays as it is).
        const settings = await this.prisma.commSettings.findUnique({ where: { organization_id: ctx.organization_id }, select: { double_opt_in_default: true } });
        const doubleOptIn = settings?.double_opt_in_default ?? true;
        const pending = dto.status === CommConsentStatus.PENDING_DOUBLE_OPT_IN || (dto.status === CommConsentStatus.OPTED_IN && doubleOptIn && before?.status !== CommConsentStatus.OPTED_IN);
        if (pending && !address) {
            throw new BadRequestException({ message: `The contact has no ${channel === CommChannel.EMAIL ? 'email address' : 'mobile number'} to send the confirmation to`, code: 'consent_no_address' });
        }
        const status = pending ? CommConsentStatus.PENDING_DOUBLE_OPT_IN : dto.status;
        const optedIn = status === CommConsentStatus.OPTED_IN;
        const optedOut = status === CommConsentStatus.OPTED_OUT;
        const data = {
            status,
            source: dto.source ?? CommConsentSource.MANUAL,
            marketing_opted_in: optedIn,
            consented_at: optedIn ? now : before?.consented_at ?? null,
            withdrawn_at: optedOut ? now : null,
            confirmation_token: pending ? randomToken(24) : null,
            confirmation_expires_at: pending ? new Date(now.getTime() + CONFIRM_DAYS * 86_400_000) : null,
            ...(pending && { confirmed_at: null }),
            notes: dto.notes ?? before?.notes ?? null,
            evidence: (dto.evidence ?? before?.evidence ?? undefined) as Prisma.InputJsonValue,
            updated_by_membership_id: ctx.membership_id,
        };
        const consent = await this.prisma.commConsent.upsert({
            where: { contact_id_channel: { contact_id: contactId, channel } },
            update: data,
            create: { organization_id: ctx.organization_id, contact_id: contactId, channel, ...data },
        });
        // Opt-out also suppresses the address for marketing; opt-in lifts an unsubscribe / consent-withdrawn suppression.
        if (address && optedOut) {
            await this.prisma.commSuppression.upsert({
                where: { organization_id_channel_address: { organization_id: ctx.organization_id, channel, address } },
                update: { removed_at: null, reason: CommSuppressionReason.CONSENT_WITHDRAWN },
                create: { organization_id: ctx.organization_id, channel, address, contact_id: contactId, reason: CommSuppressionReason.CONSENT_WITHDRAWN, created_by_membership_id: ctx.membership_id },
            });
        } else if (address && optedIn) {
            await this.prisma.commSuppression.updateMany({
                where: { organization_id: ctx.organization_id, channel, address, removed_at: null, reason: { in: [CommSuppressionReason.UNSUBSCRIBE, CommSuppressionReason.CONSENT_WITHDRAWN] } },
                data: { removed_at: now, removed_by_membership_id: ctx.membership_id },
            });
        }
        await this.audit.record(ctx, 'communications.consent.updated', {
            resource_type: 'comm_consent', resource_id: contactId,
            metadata: { channel, before: before ? { status: before.status, source: before.source } : null, after: { status, source: data.source }, requested_status: dto.status, sensitive: true },
        });
        this.events.publish(ctx, { event_key: 'communications.consent.updated', module: ModuleKey.COMMUNICATION, entity_type: RecordEntityType.CRM_CONTACT, entity_id: contactId, payload: { channel, status } });
        if (pending && address && consent.confirmation_token) await this.sendConfirmation(ctx.organization_id, contactId, channel, address, consent.confirmation_token, ctx.membership_id);
        return consent;
    }

    confirmUrl(token: string) {
        return `${this.dispatch.apiBase}/communications/confirm/${token}`;
    }

    /** The double opt-in request: a transactional email or SMS with the confirmation link, sent through the normal pipeline. */
    private async sendConfirmation(organizationId: string, contactId: string, channel: CommChannel, address: string, token: string, membershipId: string | null) {
        const [org, contact, sender] = await Promise.all([
            this.prisma.organization.findUnique({ where: { id: organizationId }, select: { display_name: true } }),
            this.prisma.crmContact.findUnique({ where: { id: contactId }, select: { first_name: true, last_name: true, company_id: true } }),
            this.prisma.commSenderIdentity.findFirst({ where: { organization_id: organizationId, channel, status: CommSenderIdentityStatus.VERIFIED }, orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }], select: { id: true } }),
        ]);
        const orgName = org?.display_name ?? 'us';
        const url = this.confirmUrl(token);
        const name = [contact?.first_name, contact?.last_name].filter(Boolean).join(' ') || null;
        const text = channel === CommChannel.EMAIL
            ? `Please confirm that you want to receive updates from ${orgName}:\n${url}\n\nIf you did not ask for this, ignore this email. The link expires in ${CONFIRM_DAYS} days.`
            : `${orgName}: confirm you want our messages: ${url}`;
        const email = channel === CommChannel.EMAIL ? await this.branding.forOrganization(organizationId) : null;
        const html = email
            ? renderEmail(email.branding, email.language, {
                heading: 'Confirm your subscription',
                paragraphs: [`Please confirm that you want to receive updates from ${orgName}.`],
                note: `If you did not ask for this, ignore this email. The link expires in ${CONFIRM_DAYS} days.`,
            }, { label: 'Confirm my subscription', url }).html
            : null;
        const message = await this.prisma.commMessage.create({
            data: {
                organization_id: organizationId,
                channel,
                kind: CommMessageKind.TRANSACTIONAL,
                source: CommMessageSource.MODULE,
                status: CommMessageStatus.QUEUED,
                subject: channel === CommChannel.EMAIL ? `Confirm your subscription to ${orgName}` : null,
                body_text: text,
                body_html: html,
                sender_identity_id: sender?.id ?? null,
                sent_by_membership_id: membershipId,
                recipient_kind: 'CRM_CONTACT',
                to_address: address,
                to_name: name,
                recipient_contact_id: contactId,
                company_id: contact?.company_id ?? null,
                source_entity_type: RecordEntityType.CRM_CONTACT,
                source_entity_id: contactId,
                tracking_enabled: false,
                queued_at: new Date(),
                recipients: { create: [{ role: 'TO', kind: 'CRM_CONTACT', address, name, contact_id: contactId }] },
            },
            select: { id: true },
        });
        await this.dispatch.dispatch(message.id);
    }

    /** Public: the consent a confirmation link is for (null for an unknown token). */
    async confirmationTarget(token: string) {
        return this.prisma.commConsent.findUnique({
            where: { confirmation_token: token },
            select: { id: true, status: true, channel: true, confirmation_expires_at: true, organization: { select: { display_name: true } } },
        });
    }

    /** Public: the contact confirms the double opt-in. The consent becomes OPTED_IN and unsubscribe suppressions are lifted. */
    async confirm(token: string, evidence: { ip?: string | null; user_agent?: string | null }) {
        const consent = await this.prisma.commConsent.findUnique({ where: { confirmation_token: token }, include: { contact: { select: { email: true, mobile: true, phone: true } } } });
        if (!consent) throw new NotFoundException({ message: 'Confirmation link not found', code: 'consent_confirmation_invalid' });
        if (consent.status !== CommConsentStatus.PENDING_DOUBLE_OPT_IN) return consent;
        if (consent.confirmation_expires_at && consent.confirmation_expires_at < new Date()) throw new GoneException({ message: 'This confirmation link has expired', code: 'consent_confirmation_expired' });
        const now = new Date();
        const prior = consent.evidence && typeof consent.evidence === 'object' && !Array.isArray(consent.evidence) ? (consent.evidence as Record<string, unknown>) : {};
        const updated = await this.prisma.commConsent.update({
            where: { id: consent.id },
            data: {
                status: CommConsentStatus.OPTED_IN,
                marketing_opted_in: true,
                consented_at: now,
                confirmed_at: now,
                withdrawn_at: null,
                confirmation_token: null,
                confirmation_expires_at: null,
                evidence: { ...prior, double_opt_in: { confirmed_at: now.toISOString(), ip: evidence.ip ?? null, user_agent: evidence.user_agent ?? null } } as Prisma.InputJsonValue,
            },
        });
        const address = normalizeAddress(consent.channel, consent.channel === CommChannel.EMAIL ? consent.contact.email : consent.contact.mobile ?? consent.contact.phone);
        if (address) {
            await this.prisma.commSuppression.updateMany({
                where: { organization_id: consent.organization_id, channel: consent.channel, address, removed_at: null, reason: { in: [CommSuppressionReason.UNSUBSCRIBE, CommSuppressionReason.CONSENT_WITHDRAWN] } },
                data: { removed_at: now },
            });
        }
        const ctx = systemContext(consent.organization_id);
        await this.audit.record(ctx, 'communications.consent.confirmed', { resource_type: 'comm_consent', resource_id: consent.contact_id, metadata: { channel: consent.channel, after: { status: 'OPTED_IN' }, sensitive: true } });
        this.events.publish(ctx, { event_key: 'communications.consent.updated', module: ModuleKey.COMMUNICATION, entity_type: RecordEntityType.CRM_CONTACT, entity_id: consent.contact_id, payload: { channel: consent.channel, status: CommConsentStatus.OPTED_IN, confirmed: true } });
        return updated;
    }

    // ------------------------------------------------------------------ suppressions

    async suppressions(ctx: OrgContext, query: SuppressionQuery) {
        const where: Prisma.CommSuppressionWhereInput = {
            organization_id: ctx.organization_id,
            ...(query.removed ? { removed_at: { not: null } } : { removed_at: null }),
            ...(query.channel && { channel: query.channel }),
            ...(query.reason && { reason: query.reason }),
            ...(query.search && { address: { contains: query.search.toLowerCase() } }),
        };
        const [items, total] = await Promise.all([
            this.prisma.commSuppression.findMany({
                where,
                ...skipTake(query),
                orderBy: orderBy(query, ['created_at', 'address', 'expires_at'], 'created_at'),
                include: {
                    contact: { select: { id: true, first_name: true, last_name: true } },
                    campaign: { select: { id: true, name: true } },
                },
            }),
            this.prisma.commSuppression.count({ where }),
        ]);
        return paginate(items, total, query);
    }

    async addSuppression(ctx: OrgContext, dto: CreateSuppressionDto) {
        const address = normalizeAddress(dto.channel, dto.address);
        if (!address) throw new BadRequestException({ message: dto.channel === CommChannel.EMAIL ? 'Enter a valid email address' : 'Enter a phone number in E.164 format (+306912345678)', code: 'invalid_address' });
        const contact = await this.prisma.crmContact.findFirst({
            where: { organization_id: ctx.organization_id, ...(dto.channel === CommChannel.EMAIL ? { email: { equals: address, mode: 'insensitive' } } : { OR: [{ mobile: address }, { phone: address }] }) },
            select: { id: true },
        });
        const data = {
            reason: dto.reason ?? CommSuppressionReason.MANUAL,
            notes: dto.notes ?? null,
            expires_at: dto.expires_at ? new Date(dto.expires_at) : null,
            blocks_transactional: dto.blocks_transactional ?? false,
            contact_id: contact?.id ?? null,
            removed_at: null,
            removed_by_membership_id: null,
            created_by_membership_id: ctx.membership_id,
        };
        const row = await this.prisma.commSuppression.upsert({
            where: { organization_id_channel_address: { organization_id: ctx.organization_id, channel: dto.channel, address } },
            update: data,
            create: { organization_id: ctx.organization_id, channel: dto.channel, address, ...data },
        });
        await this.audit.record(ctx, 'communications.suppression.added', { resource_type: 'comm_suppression', resource_id: row.id, metadata: { channel: dto.channel, address, reason: data.reason, sensitive: true } });
        this.events.publish(ctx, { event_key: 'communications.suppression.added', module: ModuleKey.COMMUNICATION, entity_kind: 'comm_suppression', entity_id: row.id, payload: { channel: dto.channel, reason: data.reason } });
        return row;
    }

    async removeSuppression(ctx: OrgContext, id: string, reason?: string) {
        const row = await this.prisma.commSuppression.findFirst({ where: { id, organization_id: ctx.organization_id } });
        if (!row) throw notFound('Suppression', 'suppression_not_found');
        const updated = await this.prisma.commSuppression.update({
            where: { id },
            data: { removed_at: new Date(), removed_by_membership_id: ctx.membership_id, notes: reason ? `${row.notes ? `${row.notes}\n` : ''}Removed: ${reason}` : row.notes },
        });
        await this.audit.record(ctx, 'communications.suppression.removed', { resource_type: 'comm_suppression', resource_id: id, metadata: { channel: row.channel, address: row.address, previous_reason: row.reason, reason, sensitive: true } });
        this.events.publish(ctx, { event_key: 'communications.suppression.removed', module: ModuleKey.COMMUNICATION, entity_kind: 'comm_suppression', entity_id: id, payload: { channel: row.channel } });
        return updated;
    }
}
