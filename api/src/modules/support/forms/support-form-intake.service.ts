import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleKey, SupportConversation } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { externalContext } from '@/shared/authorization/utils/system-context.utils';
import { FieldsSchema, FormField } from '@/modules/docs/dto/form.dto';
import { ConversationsService } from '../conversations/conversations.service';
import { PublishedEvent } from '@/shared/events/interfaces/events.interface';
import { isUniqueViolation } from '@/core/databases/prisma/prisma-errors.utils';

const NAME_HINT = /(^|_|\b)(full_?name|name|your_?name|contact_?name)($|_|\b)/i;
const PHONE_HINT = /phone|mobile|tel/i;

/**
 * Form channels (13 §1, §5). A FORM channel links a Docs form (16); every response to it opens a support conversation
 * in the channel's inbox, with the answers as the customer's first message. Replies go to the respondent by email.
 * Anonymous forms (the ones with a public link) never store who answered: the customer is only what the answers say
 * (name, email and phone questions). A signed-in member's account is used only on non-anonymous forms.
 */
@Injectable()
export class SupportFormIntakeService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(SupportFormIntakeService.name);
    private readonly listener = (e: PublishedEvent) => {
        if (e.event_key !== 'docs.form.submitted' || !e.entity_id) return;
        const formId = (e.payload as Record<string, unknown> | undefined)?.form_id;
        if (typeof formId !== 'string') return;
        this.intake(e.organization_id, formId, e.entity_id).catch((err) => this.logger.warn(`form response ${e.entity_id} not turned into a conversation: ${(err as Error).message}`));
    };

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly conversations: ConversationsService,
    ) { }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    async intake(organizationId: string, formId: string, submissionId: string) {
        const channel = await this.prisma.supportChannel.findFirst({
            where: { organization_id: organizationId, type: 'FORM', form_id: formId, is_active: true },
            orderBy: { created_at: 'asc' },
            select: { id: true, inbox_id: true, type: true },
        });
        if (!channel) return null;
        const sub = await this.prisma.formSubmission.findFirst({
            where: { id: submissionId, organization_id: organizationId, form_id: formId },
            include: {
                form: { select: { name: true } },
                form_version: { select: { fields_schema: true } },
                respondent: { select: { user: { select: { email: true, display_name: true, first_name: true, last_name: true } } } },
            },
        });
        if (!sub) return null;

        const parsed = FieldsSchema.safeParse(sub.form_version.fields_schema ?? []);
        const fields = parsed.success ? parsed.data : [];
        const answers = (sub.answers ?? {}) as Record<string, unknown>;
        const pick = (test: (f: FormField) => boolean) => {
            const f = fields.find((x) => test(x) && typeof answers[x.key] === 'string' && (answers[x.key] as string).trim());
            return f ? (answers[f.key] as string).trim() : null;
        };
        const user = sub.is_anonymous ? null : sub.respondent?.user;
        const email = (pick((f) => f.type === 'EMAIL') ?? user?.email ?? null)?.toLowerCase() ?? null;
        const name = pick((f) => f.type === 'SHORT_TEXT' && (NAME_HINT.test(f.key) || NAME_HINT.test(f.label)))
            ?? (user ? user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ') || null : null);
        const phone = pick((f) => f.type === 'SHORT_TEXT' && (PHONE_HINT.test(f.key) || PHONE_HINT.test(f.label)));
        const contact = email
            ? await this.prisma.crmContact.findFirst({ where: { organization_id: organizationId, email: { equals: email, mode: 'insensitive' } }, select: { id: true, company_id: true, first_name: true, last_name: true, phone: true } })
            : null;
        const body = this.answersText(fields, answers) || '(No answers)';
        const subject = `${sub.form.name}${name ? ` — ${name}` : ''}`.slice(0, 300);

        let conv: SupportConversation | null;
        try {
            conv = await this.prisma.$transaction(async (tx) => {
                const c = await tx.supportConversation.create({
                    data: {
                        organization_id: organizationId,
                        inbox_id: channel.inbox_id,
                        channel_id: channel.id,
                        channel_type: 'FORM',
                        subject,
                        form_submission_id: sub.id,
                        customer_name: name ?? (contact ? [contact.first_name, contact.last_name].filter(Boolean).join(' ') : null),
                        customer_email: email,
                        customer_phone: phone ?? contact?.phone ?? null,
                        customer_user_id: null,
                        contact_id: contact?.id ?? null,
                        company_id: contact?.company_id ?? null,
                    },
                });
                await this.conversations.addMessage(tx, c.id, { kind: 'CUSTOMER', body, author_name: name, author_email: email, channel_type: 'FORM' });
                return c;
            });
        } catch (e) {
            // The same response was already turned into a conversation (event delivered twice).
            if (isUniqueViolation(e)) return null;
            throw e;
        }
        const ctx = externalContext(organizationId);
        await this.audit.record(ctx, 'support_conversation.created', {
            resource_type: 'support_conversation',
            resource_id: conv.id,
            metadata: { via: 'form', channel_id: channel.id, form_id: formId, form_submission_id: sub.id, customer_email: email },
        });
        this.events.publish(ctx, {
            event_key: 'support.conversation.created',
            module: ModuleKey.SUPPORT,
            entity_type: 'SUPPORT_CONVERSATION',
            entity_id: conv.id,
            payload: { subject, channel_type: 'FORM', channel_id: channel.id, inbox_id: channel.inbox_id, company_id: conv.company_id, via: 'form', form_id: formId, form_submission_id: sub.id },
            activity: { summary: `New form request${name ? ` from ${name}` : ''}: ${sub.form.name}`, company_id: conv.company_id },
        });
        return conv;
    }

    /** The answers as plain "Question: answer" lines in form order (long answers below the question); choices by label. */
    private answersText(fields: FormField[], answers: Record<string, unknown>) {
        const out: string[] = [];
        for (const f of fields) {
            if (f.type === 'SECTION' || f.visible === false) continue;
            const v = answers[f.key];
            if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
            const label = (x: unknown) => f.options?.find((o) => o.value === x)?.label ?? String(x);
            let text: string;
            switch (f.type) {
                case 'CHECKBOX': text = v === true ? 'Yes' : 'No'; break;
                case 'SINGLE_CHOICE': text = label(v); break;
                case 'MULTI_CHOICE': text = (Array.isArray(v) ? v : [v]).map(label).join(', '); break;
                case 'FILE_UPLOAD': text = `${(Array.isArray(v) ? v : [v]).length} file(s) attached to the form response`; break;
                case 'SIGNATURE': text = 'Signed'; break;
                default: text = String(v);
            }
            const q = /[?:]$/.test(f.label.trim()) ? f.label.trim() : `${f.label.trim()}:`;
            out.push(text.includes('\n') || text.length > 80 ? `${q}\n${text}` : `${q} ${text}`);
        }
        return out.join('\n\n');
    }
}
