import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ChannelKind, MessageKind, MessageMentionKind, ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { EditMessageDto, ReplaceAttachmentDto, ForwardMessageDto, MarkReadDto, MAX_EXPIRE_SECONDS, MIN_EXPIRE_SECONDS, PostMessageDto, RescheduleMessageDto, SaveDraftDto, SaveMessageDto, SetMessageExpiryDto } from '../dto/message.dto';
import { InboxQuery, MessageListQuery, SearchMessagesQuery } from '../dto/messaging-query.schema';
import { parseBody, preview } from '../utils/message-format.utils';
import { parseSearchText } from '../utils/message-search.utils';
import { paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { ACTIVE_MEMBER, ChannelWithMe, DM_KINDS, MEMBERSHIP_PERSON_SELECT, MessagingAccessService, USER_PUBLIC_SELECT, personName } from './messaging-access.service';
import { MessagingRealtimeService } from './messaging-realtime.service';
import { attachmentKind } from '../utils/attachment-kind.utils';
import { UNSENT_STATUSES } from '../utils/message-status.utils';
import { systemContext } from '@/modules/notifications/utils/system-context';
import { MessagingEncryptionService } from './encryption.service';
import { MessageRecordSharesService } from './record-shares.service';
import { E2EE_ALGORITHM, fromB64, toB64 } from '../utils/e2ee.utils';
import { profilePhotoUrl } from '@/shared/media/media-urls';

export const MESSAGE_INCLUDE = {
    author: { select: MEMBERSHIP_PERSON_SELECT },
    author_user: { select: USER_PUBLIC_SELECT },
    reactions: { select: { emoji: true, membership_id: true, external_user_id: true, created_at: true }, orderBy: { created_at: 'asc' } },
    attachments: { select: { id: true, document_id: true, kind: true, file_name: true, mime_type: true, size_bytes: true, preview: true, duration_seconds: true, is_encrypted: true }, orderBy: { sort_order: 'asc' } },
    mentions: { select: { kind: true, membership_id: true } },
    /** 12 §24 — references only; readers load each record with their own permissions. */
    record_shares: { select: { entity_type: true, entity_id: true }, orderBy: { sort_order: 'asc' } },
} satisfies Prisma.MessageInclude;

type MessageRow = Prisma.MessageGetPayload<{ include: typeof MESSAGE_INCLUDE }>;


interface MessageMeta {
    pending_mentions?: { membership_ids: string[]; broadcast: boolean };
    failure_reason?: string;
    forwarded?: { author_name: string; author_membership_id: string | null; channel_label: string | null; sent_at: string };
}
/** Why a scheduled message could not be sent (shown to its author). */
export const SCHEDULE_FAILURES: Record<string, string> = {
    author_inactive: 'You are no longer active in this organization',
    not_member: 'You are no longer in this conversation',
    channel_archived: 'The conversation was archived',
    thread_deleted: 'The thread was deleted',
    key_rotated: 'The conversation key changed (someone left or reset their keys): send it again',
    encrypted_conversation: 'The conversation became end-to-end encrypted: send it again encrypted',
    encryption_turned_off: 'End-to-end encryption was turned off in this channel: send it again',
};
export const messageMeta = (m: { metadata: Prisma.JsonValue }) => (m.metadata && typeof m.metadata === 'object' ? (m.metadata as MessageMeta) : {});

/** API shape of one message. Viewer-specific flags (`is_saved`) are only set on REST reads, never on realtime broadcasts. */
export function serializeMessage(m: MessageRow, extra: { is_saved?: boolean } = {}) {
    const deleted = !!m.deleted_at;
    const groups = new Map<string, { emoji: string; count: number; membership_ids: string[] }>();
    for (const r of m.reactions) {
        const g = groups.get(r.emoji) ?? { emoji: r.emoji, count: 0, membership_ids: [] };
        g.count += 1;
        if (r.membership_id) g.membership_ids.push(r.membership_id);
        groups.set(r.emoji, g);
    }
    const authorUser = m.author?.user ?? m.author_user;
    return {
        id: m.id,
        channel_id: m.channel_id,
        kind: m.kind,
        visibility: m.visibility,
        status: m.status,
        body: deleted ? '' : m.body,
        body_plain: deleted ? '' : m.body_plain,
        parent_message_id: m.parent_message_id,
        reply_count: m.reply_count,
        last_reply_at: m.last_reply_at,
        quoted_message_id: m.quoted_message_id,
        is_edited: m.is_edited,
        edited_at: m.edited_at,
        deleted_at: m.deleted_at,
        pinned_at: m.pinned_at,
        system_event: m.system_event,
        integration_source: m.integration_source,
        client_message_id: m.client_message_id,
        has_attachments: m.has_attachments,
        /** 12 §11 — scheduled delivery (author only), self-destruct time, forwarding. */
        scheduled_for: m.scheduled_for,
        sent_at: m.sent_at,
        failure_reason: messageMeta(m).failure_reason ?? null,
        expires_at: m.expires_at,
        expire_after_seconds: m.expire_after_seconds,
        expired: deleted && m.delete_reason === 'expired',
        forwarded_from_message_id: m.forwarded_from_message_id,
        forwarded: messageMeta(m).forwarded ?? null,
        /** 12 §56 — end-to-end encrypted: `body` is empty and the browser decrypts `encrypted` (null once deleted). */
        is_encrypted: m.is_encrypted,
        encrypted: m.is_encrypted && !deleted && m.ciphertext
            ? { ciphertext: toB64(m.ciphertext), iv: toB64(m.cipher_iv), epoch: m.key_epoch, algorithm: m.cipher_algorithm, sender_key_id: m.sender_key_id }
            : null,
        created_at: m.created_at,
        author: authorUser
            ? {
                membership_id: m.author_membership_id,
                user_id: authorUser.id,
                name: personName(authorUser),
                profile_photo_url: profilePhotoUrl(authorUser.profile_photo_key),
                job_title: m.author?.job_title ?? null,
                external: !m.author_membership_id,
            }
            : null,
        reactions: deleted ? [] : [...groups.values()],
        attachments: deleted ? [] : m.attachments,
        record_shares: deleted ? [] : m.record_shares,
        mentioned_membership_ids: m.mentions.filter((x) => x.kind === MessageMentionKind.MEMBER && x.membership_id).map((x) => x.membership_id as string),
        mentions_channel: m.mentions.some((x) => x.kind === MessageMentionKind.CHANNEL || x.kind === MessageMentionKind.EVERYONE),
        ...(extra.is_saved !== undefined ? { is_saved: extra.is_saved } : {}),
    };
}

export type SerializedMessage = ReturnType<typeof serializeMessage>;

/**
 * Messages, threads, reactions, pins, saved items, read state, drafts, search and inboxes (12 §10–24, §30, §46–47).
 * Every method runs the channel visibility check of MessagingAccessService first; REST, MCP and the socket gateway share it.
 */
@Injectable()
export class MessagesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: MessagingAccessService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly realtime: MessagingRealtimeService,
        private readonly encryption: MessagingEncryptionService,
        private readonly recordShares: MessageRecordSharesService,
    ) { }

    // ------------------------------------------------------------------------------------------------
    // Reads
    // ------------------------------------------------------------------------------------------------

    /**
     * Which deleted messages stay visible as a "This message was deleted" placeholder: all of them when the organization
     * turned on `show_deleted_placeholder`, otherwise only thread roots that still have replies (so threads stay readable).
     */
    private async deletedVisibility(organizationId: string): Promise<Prisma.MessageWhereInput> {
        const settings = await this.access.settings(organizationId);
        return settings.show_deleted_placeholder ? {} : { OR: [{ deleted_at: null }, { reply_count: { gt: 0 } }] };
    }

    async list(ctx: OrgContext, channelId: string, query: MessageListQuery) {
        await this.access.channelForRead(ctx, channelId);
        const where: Prisma.MessageWhereInput = {
            channel_id: channelId,
            parent_message_id: null,
            status: { notIn: UNSENT_STATUSES },
            ...(await this.deletedVisibility(ctx.organization_id)),
        };
        const cursorId = query.before ?? query.after;
        if (cursorId) {
            const cursor = await this.prisma.message.findFirst({ where: { id: cursorId, channel_id: channelId }, select: { created_at: true } });
            if (!cursor) throw new NotFoundException({ message: 'Cursor message not found', code: 'message_not_found' });
            where.created_at = query.before ? { lt: cursor.created_at } : { gt: cursor.created_at };
        }
        const ascending = !!query.after;
        const rows = await this.prisma.message.findMany({
            where,
            include: MESSAGE_INCLUDE,
            orderBy: [{ created_at: ascending ? 'asc' : 'desc' }, { id: ascending ? 'asc' : 'desc' }],
            take: query.limit + 1,
        });
        const has_more = rows.length > query.limit;
        const page = rows.slice(0, query.limit);
        if (!ascending) page.reverse();
        return { data: await this.withSaved(ctx, page), has_more };
    }

    async thread(ctx: OrgContext, messageId: string) {
        const root = await this.messageForRead(ctx, messageId);
        if (root.parent_message_id) throw new BadRequestException({ message: 'Not a thread root', code: 'not_thread_root' });
        const replies = await this.prisma.message.findMany({
            where: { parent_message_id: root.id, status: { notIn: UNSENT_STATUSES }, ...(await this.deletedVisibility(ctx.organization_id)) },
            include: MESSAGE_INCLUDE,
            orderBy: { created_at: 'asc' },
            take: 500,
        });
        const following = ctx.membership_id
            ? !!(await this.prisma.messageThreadFollower.findUnique({ where: { root_message_id_membership_id: { root_message_id: root.id, membership_id: ctx.membership_id } } }))
            : false;
        const [rootSerialized, ...rest] = await this.withSaved(ctx, [root, ...replies]);
        return { root: rootSerialized, replies: rest, following };
    }

    async findOne(ctx: OrgContext, messageId: string) {
        const m = await this.messageForRead(ctx, messageId);
        return (await this.withSaved(ctx, [m]))[0];
    }

    /**
     * 12 §30 — message search: words, "phrases" and -exclusions in the text or file names, plus filters (in, from,
     * mentions, conversation type, has, threads, saved, date range). Paginated, with the total and the terms to highlight.
     */
    async search(ctx: OrgContext, query: SearchMessagesQuery) {
        const text = parseSearchText(query.q);
        const filtered = !!(query.channel_ids?.length || query.from?.length || query.mentions?.length || query.conversation_type || query.has?.length || query.threads_only || query.saved || query.after || query.before);
        if (!filtered && query.q.replace(/["-]/g, '').trim().length < 2) {
            throw new BadRequestException({ message: 'Type at least two characters or choose a filter', code: 'search_empty' });
        }
        if (query.saved && !ctx.membership_id) return { ...paginate([], 0, query), terms: text.include };

        const contains = (t: string): Prisma.MessageWhereInput => ({
            OR: [
                { body_plain: { contains: t, mode: 'insensitive' } },
                { attachments: { some: { is_encrypted: false, file_name: { contains: t, mode: 'insensitive' } } } },
            ],
        });
        const has = new Set(query.has ?? []);
        const and: Prisma.MessageWhereInput[] = [
            ...text.include.map(contains),
            ...text.exclude.map((t): Prisma.MessageWhereInput => ({ NOT: contains(t) })),
        ];
        if (query.threads_only) and.push({ OR: [{ parent_message_id: { not: null } }, { reply_count: { gt: 0 } }] });

        const where: Prisma.MessageWhereInput = {
            organization_id: ctx.organization_id,
            deleted_at: null,
            kind: { not: MessageKind.SYSTEM },
            status: { notIn: UNSENT_STATUSES },
            // 12 §56 — encrypted messages are never indexed or searched on the server.
            is_encrypted: false,
            channel: {
                ...this.access.readableWhere(ctx),
                ...(query.conversation_type && { kind: query.conversation_type === 'dms' ? { in: DM_KINDS } : { notIn: DM_KINDS } }),
            },
            ...(query.channel_ids?.length && { channel_id: { in: query.channel_ids } }),
            ...(query.from?.length && { author_membership_id: { in: query.from } }),
            ...(query.mentions?.length && { mentions: { some: { kind: MessageMentionKind.MEMBER, membership_id: { in: query.mentions } } } }),
            ...(query.saved && { saved_by: { some: { membership_id: ctx.membership_id! } } }),
            ...((query.after || query.before) && { created_at: { ...(query.after && { gte: query.after }), ...(query.before && { lt: query.before }) } }),
            ...(has.has('link') && { has_links: true }),
            ...(has.has('file') && { has_attachments: true }),
            ...(has.has('record') && { has_record_shares: true }),
            ...(has.has('reaction') && { reaction_count: { gt: 0 } }),
            ...(has.has('pin') && { pinned_at: { not: null } }),
            ...(and.length && { AND: and }),
        };
        const direction = query.sort === 'oldest' ? 'asc' : 'desc';
        const [rows, total] = await Promise.all([
            this.prisma.message.findMany({
                where,
                include: { ...MESSAGE_INCLUDE, channel: { select: { id: true, name: true, kind: true, slug: true } } },
                orderBy: [{ created_at: direction }, { id: direction }],
                ...skipTake(query),
            }),
            this.prisma.message.count({ where }),
        ]);
        const serialized = await this.withSaved(ctx, rows);
        return { ...paginate(serialized.map((m, i) => ({ ...m, channel: rows[i].channel })), total, query), terms: text.include };
    }

    // ------------------------------------------------------------------------------------------------
    // Writes
    // ------------------------------------------------------------------------------------------------

    async post(ctx: OrgContext, channelId: string, dto: PostMessageDto) {
        const authorId = this.access.requireMembership(ctx);
        const channel = await this.access.channelForMember(ctx, channelId);
        this.access.assertCanPost(channel, channel.me);
        await this.access.assertNotRestricted(ctx, channelId);

        if (dto.client_message_id) {
            const existing = await this.prisma.message.findFirst({ where: { channel_id: channelId, client_message_id: dto.client_message_id }, include: MESSAGE_INCLUDE });
            if (existing) return serializeMessage(existing, { is_saved: false });
        }

        // 12 §56 — a fully encrypted conversation takes only encrypted messages; DMs may encrypt single messages.
        const enc = dto.encrypted;
        if (channel.is_encrypted && !enc) throw new BadRequestException({ message: 'This conversation is end-to-end encrypted: only encrypted messages can be posted (agents and integrations cannot post here)', code: 'encrypted_conversation' });
        if (enc) {
            if (dto.body.trim()) throw new BadRequestException({ message: 'An encrypted message carries no plain text', code: 'encrypted_body_plaintext' });
            if (!dto.client_message_id) throw new BadRequestException({ message: 'Encrypted messages need a client_message_id', code: 'encrypted_client_id_required' });
            await this.encryption.assertSendable(ctx, channel, enc);
        }

        let parentAuthorId: string | null = null;
        if (dto.parent_message_id) {
            const parent = await this.prisma.message.findFirst({ where: { id: dto.parent_message_id, channel_id: channelId }, select: { parent_message_id: true, deleted_at: true, author_membership_id: true } });
            if (!parent) throw new NotFoundException({ message: 'Thread not found', code: 'thread_not_found' });
            if (parent.parent_message_id) throw new BadRequestException({ message: 'Replies cannot have replies; reply in the thread instead', code: 'thread_depth' });
            if (parent.deleted_at) throw new BadRequestException({ message: 'This message was deleted', code: 'thread_deleted' });
            parentAuthorId = parent.author_membership_id;
        }
        if (dto.quoted_message_id) {
            const quoted = await this.prisma.message.findFirst({ where: { id: dto.quoted_message_id, organization_id: ctx.organization_id }, select: { channel_id: true, is_encrypted: true } });
            if (!quoted) throw new NotFoundException({ message: 'Quoted message not found', code: 'message_not_found' });
            await this.access.channelForRead(ctx, quoted.channel_id);
            if (quoted.is_encrypted && !enc) throw new BadRequestException({ message: 'An encrypted message cannot be quoted in a plain message', code: 'encrypted_quote' });
        }

        const timing = this.timing(ctx, dto);

        // Encrypted: the server cannot read the text, so the browser names the people it mentions.
        const parsed = enc ? { plain: null, has_links: false, mentioned_membership_ids: dto.mentioned_membership_ids ?? [], broadcast: !!dto.mentions_channel } : parseBody(dto.body);
        const memberIds = await this.access.memberIds(channelId);
        const mentionIds = await this.validMentionIds(ctx, parsed.mentioned_membership_ids);
        if (parsed.broadcast) await this.assertBroadcastAllowed(ctx, channel);
        const notified = new Set<string>(mentionIds);
        if (parsed.broadcast) memberIds.forEach((id) => notified.add(id));
        notified.delete(authorId);
        const notifiedMemberIds = [...notified].filter((id) => memberIds.includes(id));

        const attachments = dto.attachments ?? [];
        // 12 §24, §56 — in an encrypted message the shared records travel inside the ciphertext, never in the clear.
        if (enc && dto.record_shares?.length) throw new BadRequestException({ message: 'An encrypted message carries its shared records inside the ciphertext', code: 'encrypted_record_shares' });
        const recordShares = dto.record_shares?.length ? await this.recordShares.validate(ctx, dto.record_shares) : [];
        if (!enc && !dto.body.trim() && !attachments.length && !recordShares.length) throw new BadRequestException({ message: 'Write a message, attach a file or share a record', code: 'message_empty' });
        if (attachments.length) {
            // Only files uploaded to this channel or owned by the author can be attached (no linking of other people's documents).
            const docs = await this.prisma.document.count({
                where: {
                    id: { in: attachments.map((a) => a.document_id) },
                    organization_id: ctx.organization_id,
                    deleted_at: null,
                    OR: [{ owner_membership_id: authorId }, { attachments: { some: { entity_type: RecordEntityType.CHANNEL, entity_id: channelId } } }],
                },
            });
            if (docs !== new Set(attachments.map((a) => a.document_id)).size) throw new NotFoundException({ message: 'Attachment file not found', code: 'document_not_found' });
        }

        const now = new Date();
        const scheduled = !!timing.scheduled_for;
        const mentionRows = [
            ...mentionIds.map((id) => ({ kind: MessageMentionKind.MEMBER, membership_id: id })),
            ...(parsed.broadcast ? [{ kind: MessageMentionKind.CHANNEL, mentioned_channel_id: channelId }] : []),
        ];
        const message = await this.prisma.$transaction(async (tx) => {
            const created = await tx.message.create({
                data: {
                    organization_id: ctx.organization_id,
                    channel_id: channelId,
                    kind: MessageKind.USER,
                    visibility: dto.visibility ?? 'INTERNAL',
                    // 12 §11 — a scheduled message is invisible to everyone but its author until the timer sweep sends it.
                    status: scheduled ? 'SCHEDULED' : 'SENT',
                    scheduled_for: timing.scheduled_for,
                    author_membership_id: authorId,
                    body: enc ? '' : dto.body,
                    body_plain: parsed.plain,
                    ...(enc && { is_encrypted: true, ciphertext: fromB64(enc.ciphertext), cipher_iv: fromB64(enc.iv), key_epoch: enc.epoch, cipher_algorithm: E2EE_ALGORITHM, sender_key_id: enc.sender_key_id }),
                    parent_message_id: dto.parent_message_id ?? null,
                    quoted_message_id: dto.quoted_message_id ?? null,
                    client_message_id: dto.client_message_id ?? null,
                    sent_at: scheduled ? null : now,
                    expires_at: scheduled ? (timing.expires_at ?? null) : (timing.expires_at ?? (timing.expire_after_seconds ? new Date(now.getTime() + timing.expire_after_seconds * 1000) : null)),
                    expire_after_seconds: timing.expire_after_seconds ?? null,
                    has_links: parsed.has_links,
                    has_attachments: attachments.length > 0,
                    ...(recordShares.length && { record_shares: { create: recordShares } }),
                    // Mentions of a scheduled message are created when it is sent (so nobody sees them in Mentions before).
                    ...(scheduled ? { metadata: { pending_mentions: { membership_ids: mentionIds, broadcast: parsed.broadcast } } } : { mentions: { create: mentionRows } }),
                    attachments: {
                        create: attachments.map((a, i) => ({
                            channel_id: channelId,
                            document_id: a.document_id,
                            // 12 §56 — an encrypted file's real name and type travel inside the ciphertext.
                            kind: enc ? 'OTHER' : a.kind ?? attachmentKind(a.mime_type, a.file_name),
                            file_name: enc ? 'Encrypted file' : a.file_name,
                            mime_type: enc ? null : a.mime_type ?? null,
                            size_bytes: a.size_bytes ?? null,
                            is_encrypted: !!enc,
                            uploaded_by_user_id: ctx.user_id,
                            sort_order: i,
                        })),
                    },
                },
                include: MESSAGE_INCLUDE,
            });
            if (!scheduled) await this.applySendCounters(tx, { channelId, messageId: created.id, authorId, parentId: dto.parent_message_id ?? null, parentAuthorId, memberIds, mentionIds, notifiedMemberIds, now });
            await tx.messageDraft.deleteMany({ where: { channel_id: channelId, membership_id: authorId, thread_root_message_id: dto.parent_message_id ?? null } });
            return created;
        });

        if (scheduled) {
            await this.audit.record(ctx, 'message.scheduled', { resource_type: 'message', resource_id: message.id, metadata: { channel_id: channelId, scheduled_for: timing.scheduled_for, encrypted: !!enc, self_destruct: !!(timing.expires_at || timing.expire_after_seconds) } });
            const serialized = serializeMessage(message);
            this.realtime.toMembers([authorId], 'message.scheduled', { channel_id: channelId, message: serialized });
            return { ...serialized, is_saved: false };
        }
        const serialized = await this.announce(ctx, channel, message, { notifiedMemberIds, mentionIds, broadcast: parsed.broadcast, plain: parsed.plain });
        return { ...serialized, is_saved: false };
    }

    /** 12 §11 — validates when a message is sent and when it self-destructs. */
    private timing(ctx: OrgContext, dto: Pick<PostMessageDto, 'scheduled_for' | 'expire_after_seconds' | 'expires_at'>) {
        const now = Date.now();
        let scheduled_for: Date | null = null;
        if (dto.scheduled_for) {
            if (!ctx.can('messaging.messages.schedule')) throw new ForbiddenException({ message: 'You cannot schedule messages', code: 'permission_denied' });
            scheduled_for = new Date(dto.scheduled_for);
            if (scheduled_for.getTime() < now + 30_000) throw new BadRequestException({ message: 'Pick a time at least a minute from now', code: 'schedule_too_soon' });
            if (scheduled_for.getTime() > now + MAX_EXPIRE_SECONDS * 1000) throw new BadRequestException({ message: 'Messages can be scheduled up to a year ahead', code: 'schedule_too_far' });
        }
        if (dto.expire_after_seconds || dto.expires_at) {
            if (!ctx.can('messaging.messages.self_destruct')) throw new ForbiddenException({ message: 'You cannot send self-destructing messages', code: 'permission_denied' });
            if (dto.expire_after_seconds && dto.expires_at) throw new BadRequestException({ message: 'Use either a timer or an end time', code: 'expiry_conflict' });
        }
        let expires_at: Date | null = null;
        if (dto.expires_at) {
            expires_at = new Date(dto.expires_at);
            const from = scheduled_for?.getTime() ?? now;
            if (expires_at.getTime() < from + MIN_EXPIRE_SECONDS * 1000 - 5_000) throw new BadRequestException({ message: 'The message must stay at least a minute after it is sent', code: 'expiry_too_soon' });
            if (expires_at.getTime() > from + MAX_EXPIRE_SECONDS * 1000) throw new BadRequestException({ message: 'A message can self-destruct at most a year after it is sent', code: 'expiry_too_far' });
        }
        return { scheduled_for, expires_at, expire_after_seconds: dto.expires_at ? null : dto.expire_after_seconds ?? null };
    }

    /** Unread, mention and thread counters of a message that goes out now (posted, or a scheduled one delivered). */
    private async applySendCounters(tx: Prisma.TransactionClient, p: { channelId: string; messageId: string; authorId: string; parentId: string | null; parentAuthorId: string | null; memberIds: string[]; mentionIds: string[]; notifiedMemberIds: string[]; now: Date }) {
        const { channelId, authorId, memberIds, now } = p;
        await tx.channel.update({ where: { id: channelId }, data: { message_count: { increment: 1 }, last_message_at: now } });
        if (p.parentId) {
            await tx.message.update({ where: { id: p.parentId }, data: { reply_count: { increment: 1 }, last_reply_at: now } });
            const followers = [authorId, p.parentAuthorId, ...p.mentionIds].filter((id): id is string => !!id && memberIds.includes(id));
            for (const id of new Set(followers)) {
                await tx.messageThreadFollower.upsert({
                    where: { root_message_id_membership_id: { root_message_id: p.parentId, membership_id: id } },
                    update: id === authorId ? { last_read_at: now } : {},
                    create: { root_message_id: p.parentId, membership_id: id, last_read_at: id === authorId ? now : null },
                });
            }
        } else {
            await tx.channelReadState.updateMany({ where: { channel_id: channelId, membership_id: { in: memberIds.filter((id) => id !== authorId) } }, data: { unread_count: { increment: 1 } } });
        }
        if (p.notifiedMemberIds.length) {
            await tx.channelReadState.updateMany({ where: { channel_id: channelId, membership_id: { in: p.notifiedMemberIds } }, data: { mention_count: { increment: 1 } } });
        }
        if (!p.parentId) {
            await tx.channelReadState.upsert({
                where: { channel_id_membership_id: { channel_id: channelId, membership_id: authorId } },
                update: { last_read_message_id: p.messageId, last_read_at: now, unread_count: 0, mention_count: 0 },
                create: { channel_id: channelId, membership_id: authorId, last_read_message_id: p.messageId, last_read_at: now },
            });
        }
    }

    /** Audit, event (notifications, automation, webhooks) and realtime of a message that just went out. */
    private async announce(ctx: OrgContext, channel: { id: string; kind: ChannelKind; name: string | null }, message: MessageRow, p: { notifiedMemberIds: string[]; mentionIds: string[]; broadcast: boolean; plain: string | null; forwarded?: boolean }) {
        const serialized = serializeMessage(message);
        const enc = message.is_encrypted;
        await this.audit.record(ctx, p.forwarded ? 'message.forwarded_copy' : 'message.posted', { resource_type: 'message', resource_id: message.id, metadata: { channel_id: channel.id, parent_message_id: message.parent_message_id, mentions: p.mentionIds.length, broadcast: p.broadcast, encrypted: enc, scheduled: !!message.scheduled_for, self_destruct: !!message.expires_at, forwarded_from_message_id: message.forwarded_from_message_id } });
        this.events.publish(ctx, {
            event_key: 'messaging.message.posted',
            module: ModuleKey.MESSAGING,
            entity_type: RecordEntityType.MESSAGE,
            entity_id: message.id,
            payload: {
                channel_id: channel.id,
                channel_kind: channel.kind,
                channel_name: channel.name,
                message_id: message.id,
                parent_message_id: message.parent_message_id,
                author_membership_id: message.author_membership_id,
                mentioned_membership_ids: p.notifiedMemberIds,
                encrypted: enc,
                preview: enc ? '🔒 Encrypted message' : message.expires_at ? '⏱ Self-destructing message' : preview(p.plain || (message.record_shares.length ? `Shared ${message.record_shares.length === 1 ? 'an item' : `${message.record_shares.length} items`}` : '')),
            },
        });
        this.realtime.toChannel(channel.id, 'message.created', { channel_id: channel.id, message: serialized });
        if (p.notifiedMemberIds.length) this.realtime.toMembers(p.notifiedMemberIds, 'mention.created', { channel_id: channel.id, message_id: message.id });
        return serialized;
    }

    /** SYSTEM message (member joined/left, channel renamed/archived). Not counted as unread. */
    async postSystem(ctx: OrgContext, channelId: string, systemEvent: string, body: string) {
        const now = new Date();
        const message = await this.prisma.message.create({
            data: { organization_id: ctx.organization_id, channel_id: channelId, kind: MessageKind.SYSTEM, status: 'SENT', author_membership_id: ctx.membership_id, body, body_plain: body, system_event: systemEvent, sent_at: now },
            include: MESSAGE_INCLUDE,
        });
        await this.prisma.channel.update({ where: { id: channelId }, data: { message_count: { increment: 1 }, last_message_at: now } });
        this.realtime.toChannel(channelId, 'message.created', { channel_id: channelId, message: serializeMessage(message) });
        return message;
    }

    async edit(ctx: OrgContext, messageId: string, dto: EditMessageDto) {
        const me = this.access.requireMembership(ctx);
        const m = await this.messageForRead(ctx, messageId);
        if (m.author_membership_id !== me || m.kind !== MessageKind.USER) throw new ForbiddenException({ message: 'You can only edit your own messages', code: 'message_not_author' });
        if (m.deleted_at) throw new BadRequestException({ message: 'This message was deleted', code: 'message_deleted' });
        const channel = await this.access.channelForMember(ctx, m.channel_id);
        this.access.assertNotArchived(channel);
        const settings = await this.access.settings(ctx.organization_id);
        // 12 §11 — a scheduled message is edited freely until it is sent: no history, no "edited" mark, mentions wait.
        const unsent = UNSENT_STATUSES.includes(m.status);
        if (!unsent && settings.edit_time_limit_minutes != null && Date.now() - m.created_at.getTime() > settings.edit_time_limit_minutes * 60_000) {
            throw new ForbiddenException({ message: `Messages can only be edited within ${settings.edit_time_limit_minutes} minutes`, code: 'edit_window_passed' });
        }
        // 12 §56 — an encrypted message is edited with new ciphertext; a plain one stays plain.
        const enc = dto.encrypted;
        if (m.is_encrypted !== !!enc) throw new BadRequestException({ message: m.is_encrypted ? 'Encrypted messages are edited encrypted' : 'A plain message cannot become encrypted', code: 'encrypted_edit_mismatch' });
        if (enc) {
            if (dto.body.trim()) throw new BadRequestException({ message: 'An encrypted message carries no plain text', code: 'encrypted_body_plaintext' });
            await this.encryption.assertSendable(ctx, channel, enc);
        }
        const replacements = await this.validReplacements(ctx, m, dto.replace_attachments ?? []);
        if (!enc) {
            // A message that keeps a file (an edited snippet) may have no text.
            if (!dto.body.trim() && !m.attachments.length) throw new BadRequestException({ message: 'Write a message', code: 'message_empty' });
            if (dto.body === m.body && !replacements.length) return (await this.withSaved(ctx, [m]))[0];
        }
        const parsed = enc ? { plain: null, has_links: false, mentioned_membership_ids: dto.mentioned_membership_ids ?? [], broadcast: !!dto.mentions_channel } : parseBody(dto.body);
        const mentionIds = await this.validMentionIds(ctx, parsed.mentioned_membership_ids);
        if (parsed.broadcast) await this.assertBroadcastAllowed(ctx, channel);

        const updated = await this.prisma.$transaction(async (tx) => {
            if (settings.preserve_edit_history && !unsent) {
                const count = await tx.messageVersion.count({ where: { message_id: m.id } });
                await tx.messageVersion.create({
                    data: { message_id: m.id, version: count + 1, body: m.body, body_rich: m.body_rich ?? undefined, ciphertext: m.ciphertext, cipher_iv: m.cipher_iv, key_epoch: m.key_epoch, edited_by_user_id: ctx.user_id },
                });
            }
            await tx.messageMention.deleteMany({ where: { message_id: m.id, kind: { in: [MessageMentionKind.MEMBER, MessageMentionKind.CHANNEL] } } });
            // 12 §22 — an edited file points at its new document; the previous one stays in 17 Documents as history.
            for (const r of replacements) {
                await tx.messageAttachment.update({
                    where: { id: r.attachment_id },
                    data: {
                        document_id: r.document_id,
                        // 12 §56 — an encrypted file's real name and type travel inside the ciphertext.
                        ...(m.is_encrypted ? { size_bytes: r.size_bytes ?? null } : { file_name: r.file_name, mime_type: r.mime_type ?? null, size_bytes: r.size_bytes ?? null, kind: attachmentKind(r.mime_type, r.file_name) }),
                        uploaded_by_user_id: ctx.user_id,
                    },
                });
            }
            return tx.message.update({
                where: { id: m.id },
                data: {
                    body: enc ? '' : dto.body,
                    body_plain: parsed.plain,
                    has_links: parsed.has_links,
                    ...(enc && { ciphertext: fromB64(enc.ciphertext), cipher_iv: fromB64(enc.iv), key_epoch: enc.epoch, cipher_algorithm: E2EE_ALGORITHM, sender_key_id: enc.sender_key_id }),
                    ...(unsent
                        ? { metadata: { ...messageMeta(m), pending_mentions: { membership_ids: mentionIds, broadcast: parsed.broadcast } } as Prisma.InputJsonValue }
                        : {
                            is_edited: true,
                            edited_at: new Date(),
                            mentions: {
                                create: [
                                    ...mentionIds.map((id) => ({ kind: MessageMentionKind.MEMBER, membership_id: id })),
                                    ...(parsed.broadcast ? [{ kind: MessageMentionKind.CHANNEL, mentioned_channel_id: m.channel_id }] : []),
                                ],
                            },
                        }),
                },
                include: MESSAGE_INCLUDE,
            });
        });
        const files = replacements.map((r) => ({ attachment_id: r.attachment_id, before_document_id: m.attachments.find((a) => a.id === r.attachment_id)?.document_id, after_document_id: r.document_id }));
        await this.audit.record(ctx, 'message.edited', { resource_type: 'message', resource_id: m.id, metadata: { channel_id: m.channel_id, scheduled: unsent, ...(files.length && { files }), ...(enc ? { encrypted: true } : { before: { body: m.body }, after: { body: dto.body } }) } });
        if (unsent) {
            this.realtime.toMembers([me], 'message.scheduled', { channel_id: m.channel_id, message: serializeMessage(updated) });
            return (await this.withSaved(ctx, [updated]))[0];
        }
        this.events.publish(ctx, { event_key: 'messaging.message.updated', module: ModuleKey.MESSAGING, entity_type: RecordEntityType.MESSAGE, entity_id: m.id, payload: { channel_id: m.channel_id, message_id: m.id } });
        const serialized = serializeMessage(updated);
        this.realtime.toChannel(m.channel_id, 'message.updated', { channel_id: m.channel_id, message: serialized });
        return (await this.withSaved(ctx, [updated]))[0];
    }

    /**
     * 12 §22 — files of a message replaced on edit (an edited snippet): each attachment must belong to the message and each
     * new document must have been uploaded to this channel by the caller, not linked to another message yet.
     */
    private async validReplacements(ctx: OrgContext, m: MessageRow, list: ReplaceAttachmentDto[]) {
        if (!list.length) return [];
        const ids = new Set(m.attachments.map((a) => a.id));
        if (list.some((r) => !ids.has(r.attachment_id)) || new Set(list.map((r) => r.attachment_id)).size !== list.length) {
            throw new NotFoundException({ message: 'That file is not part of this message', code: 'attachment_not_found' });
        }
        const docIds = [...new Set(list.map((r) => r.document_id))];
        if (docIds.length !== list.length) throw new BadRequestException({ message: 'Each file needs its own upload', code: 'document_reused' });
        const docs = await this.prisma.document.count({
            where: {
                id: { in: docIds },
                organization_id: ctx.organization_id,
                deleted_at: null,
                created_by_user_id: ctx.user_id,
                attachments: { some: { entity_type: RecordEntityType.CHANNEL, entity_id: m.channel_id } },
            },
        });
        const used = await this.prisma.messageAttachment.count({ where: { document_id: { in: docIds } } });
        if (docs !== docIds.length || used) throw new NotFoundException({ message: 'Upload the new file to this conversation first', code: 'document_not_found' });
        return list;
    }

    async remove(ctx: OrgContext, messageId: string) {
        const me = this.access.requireMembership(ctx);
        const m = await this.messageForRead(ctx, messageId);
        if (m.deleted_at) return { success: true };
        if (UNSENT_STATUSES.includes(m.status)) {
            // 12 §11 — cancelling a scheduled message: nobody saw it, so it is removed entirely.
            if (m.author_membership_id !== me) throw new ForbiddenException({ message: 'You can only cancel your own scheduled messages', code: 'message_not_author' });
            await this.prisma.message.delete({ where: { id: m.id } });
            await this.audit.record(ctx, 'message.schedule_cancelled', { resource_type: 'message', resource_id: m.id, metadata: { channel_id: m.channel_id, scheduled_for: m.scheduled_for } });
            this.realtime.toMembers([me], 'message.unscheduled', { channel_id: m.channel_id, message_id: m.id });
            return { success: true, placeholder: false };
        }
        const settings = await this.access.settings(ctx.organization_id);
        const own = m.author_membership_id === me;
        let reason: 'self' | 'admin';
        if (own && settings.allow_delete_own_messages && (settings.delete_own_time_limit_minutes == null || Date.now() - m.created_at.getTime() <= settings.delete_own_time_limit_minutes * 60_000)) {
            reason = 'self';
        } else if (ctx.can('messaging.messages.delete_any') && settings.allow_admin_delete_messages) {
            reason = 'admin';
        } else {
            throw new ForbiddenException({ message: own ? 'The time to delete this message has passed' : 'You can only delete your own messages', code: 'message_delete_denied' });
        }
        const now = new Date();
        await this.prisma.$transaction(async (tx) => {
            // 12 §56 — deleting an encrypted message wipes its ciphertext.
            await tx.message.update({ where: { id: m.id }, data: { deleted_at: now, deleted_by_user_id: ctx.user_id, delete_reason: reason, status: 'DELETED', pinned_at: null, ...(m.is_encrypted && { ciphertext: null, cipher_iv: null }) } });
            await tx.channelPin.deleteMany({ where: { message_id: m.id } });
            if (m.parent_message_id) await tx.message.update({ where: { id: m.parent_message_id }, data: { reply_count: { decrement: 1 } } });
        });
        await this.audit.record(ctx, 'message.deleted', { resource_type: 'message', resource_id: m.id, metadata: { channel_id: m.channel_id, reason, author_membership_id: m.author_membership_id } });
        this.events.publish(ctx, { event_key: 'messaging.message.deleted', module: ModuleKey.MESSAGING, entity_type: RecordEntityType.MESSAGE, entity_id: m.id, payload: { channel_id: m.channel_id, reason } });
        // `placeholder`: clients keep a "This message was deleted" row instead of removing the message.
        const placeholder = settings.show_deleted_placeholder || m.reply_count > 0;
        this.realtime.toChannel(m.channel_id, 'message.deleted', { channel_id: m.channel_id, message_id: m.id, parent_message_id: m.parent_message_id, has_replies: m.reply_count > 0, placeholder });
        return { success: true, placeholder };
    }

    // ------------------------------------------------------------------------------------------------
    // 12 §11 Scheduled messages
    // ------------------------------------------------------------------------------------------------

    /** My messages that are not sent yet (scheduled, or delivery failed), soonest first. */
    async scheduledList(ctx: OrgContext, channelId?: string) {
        const me = this.access.requireMembership(ctx);
        const rows = await this.prisma.message.findMany({
            where: { organization_id: ctx.organization_id, author_membership_id: me, status: { in: UNSENT_STATUSES }, deleted_at: null, ...(channelId && { channel_id: channelId }), channel: this.access.readableWhere(ctx) },
            include: { ...MESSAGE_INCLUDE, channel: { select: { id: true, name: true, kind: true, slug: true } } },
            orderBy: { scheduled_for: 'asc' },
            take: 200,
        });
        return { data: rows.map((r) => ({ ...serializeMessage(r), channel: r.channel })) };
    }

    /** Move a scheduled (or failed) message to another time; a time that has passed sends it now. */
    async reschedule(ctx: OrgContext, messageId: string, dto: RescheduleMessageDto) {
        const me = this.access.requireMembership(ctx);
        const m = await this.messageForRead(ctx, messageId);
        if (m.author_membership_id !== me) throw new ForbiddenException({ message: 'You can only reschedule your own messages', code: 'message_not_author' });
        if (m.status !== 'SCHEDULED' && m.status !== 'FAILED') throw new BadRequestException({ message: 'This message is not scheduled', code: 'message_not_scheduled' });
        const when = new Date(dto.scheduled_for);
        const now = Date.now();
        if (when.getTime() > now + MAX_EXPIRE_SECONDS * 1000) throw new BadRequestException({ message: 'Messages can be scheduled up to a year ahead', code: 'schedule_too_far' });
        const sendNow = when.getTime() <= now + 1000;
        const at = sendNow ? new Date(now) : when;
        if (m.expires_at && !m.expire_after_seconds && m.expires_at.getTime() < at.getTime() + MIN_EXPIRE_SECONDS * 1000) {
            throw new BadRequestException({ message: 'It would self-destruct before or right after it is sent: change the time', code: 'expiry_too_soon' });
        }
        const meta = { ...messageMeta(m) };
        delete meta.failure_reason;
        const updated = await this.prisma.message.update({ where: { id: m.id }, data: { status: 'SCHEDULED', scheduled_for: at, metadata: meta as Prisma.InputJsonValue }, include: MESSAGE_INCLUDE });
        await this.audit.record(ctx, 'message.rescheduled', { resource_type: 'message', resource_id: m.id, metadata: { channel_id: m.channel_id, from: m.scheduled_for, to: at, now: sendNow } });
        if (sendNow) {
            const res = await this.deliverScheduled(m.id);
            if (res.status === 'FAILED') throw new ConflictException({ message: SCHEDULE_FAILURES[res.reason] ?? 'The message could not be sent', code: `schedule_${res.reason}` });
            if (res.status === 'SENT') return res.message;
        }
        const serialized = serializeMessage(updated);
        this.realtime.toMembers([me], 'message.scheduled', { channel_id: m.channel_id, message: serialized });
        return serialized;
    }

    /**
     * 12 §11 — change when my message disappears: a new timer (counted from now, or from sending for a scheduled
     * message), a date and time, or off. Works on sent and scheduled messages, and can give a plain message a timer.
     */
    async setExpiry(ctx: OrgContext, messageId: string, dto: SetMessageExpiryDto) {
        const me = this.access.requireMembership(ctx);
        const m = await this.messageForRead(ctx, messageId);
        if (m.author_membership_id !== me || m.kind !== MessageKind.USER) throw new ForbiddenException({ message: 'You can only change the timer of your own messages', code: 'message_not_author' });
        if (m.deleted_at) throw new BadRequestException({ message: 'This message was deleted', code: 'message_deleted' });
        const given = [dto.off, dto.expire_after_seconds, dto.expires_at].filter((v) => v !== undefined && v !== false).length;
        if (given !== 1) throw new BadRequestException({ message: 'Give a timer, a date and time, or off', code: 'expiry_conflict' });
        const channel = await this.access.channelForMember(ctx, m.channel_id);
        this.access.assertNotArchived(channel);

        const unsent = UNSENT_STATUSES.includes(m.status);
        const from = unsent && m.scheduled_for ? m.scheduled_for.getTime() : Date.now();
        let expires_at: Date | null = null;
        let expire_after_seconds: number | null = null;
        if (dto.expires_at) {
            expires_at = new Date(dto.expires_at);
            if (expires_at.getTime() < from + MIN_EXPIRE_SECONDS * 1000 - 5_000) throw new BadRequestException({ message: unsent ? 'The message must stay at least a minute after it is sent' : 'Pick a time at least a minute from now', code: 'expiry_too_soon' });
            if (expires_at.getTime() > from + MAX_EXPIRE_SECONDS * 1000) throw new BadRequestException({ message: 'A message can self-destruct at most a year ahead', code: 'expiry_too_far' });
        } else if (dto.expire_after_seconds) {
            expire_after_seconds = dto.expire_after_seconds;
            // A scheduled message starts its timer when it is sent (deliverScheduled); a sent one starts now.
            expires_at = unsent ? null : new Date(Date.now() + dto.expire_after_seconds * 1000);
        }

        const updated = await this.prisma.message.update({ where: { id: m.id }, data: { expires_at, expire_after_seconds }, include: MESSAGE_INCLUDE });
        await this.audit.record(ctx, 'message.expiry_changed', { resource_type: 'message', resource_id: m.id, metadata: { channel_id: m.channel_id, scheduled: unsent, from: m.expires_at, to: expires_at, after_seconds: expire_after_seconds, off: !!dto.off } });
        const serialized = serializeMessage(updated);
        if (unsent) this.realtime.toMembers([me], 'message.scheduled', { channel_id: m.channel_id, message: serialized });
        else this.realtime.toChannel(m.channel_id, 'message.updated', { channel_id: m.channel_id, message: serialized });
        return serialized;
    }

    /**
     * Send one due scheduled message (timer sweep, or "send now"). Claimed atomically, so several API instances never send
     * it twice. It fails, instead of reaching the wrong people, when the author left the conversation or lost access, the
     * conversation was archived, or — encrypted — its key changed since it was encrypted.
     */
    async deliverScheduled(messageId: string): Promise<{ status: 'SENT'; message: SerializedMessage } | { status: 'FAILED'; reason: string; message: SerializedMessage; author_membership_id: string } | { status: 'SKIPPED' }> {
        const claimed = await this.prisma.message.updateMany({ where: { id: messageId, status: 'SCHEDULED', scheduled_for: { lte: new Date() } }, data: { status: 'SENDING' } });
        if (!claimed.count) return { status: 'SKIPPED' };
        const m = await this.prisma.message.findUniqueOrThrow({ where: { id: messageId }, include: MESSAGE_INCLUDE });
        const channel = await this.prisma.channel.findUniqueOrThrow({ where: { id: m.channel_id } });
        // Only people schedule messages; a row without an author (imported / integration data) is never delivered.
        const authorId = m.author_membership_id ?? '';
        const author = authorId ? await this.prisma.membership.findUnique({ where: { id: authorId }, select: { user_id: true, status: true } }) : null;
        const ctx: OrgContext = { ...systemContext(m.organization_id, authorId || null), user_id: author?.user_id ?? null };

        const fail = async (reason: string) => {
            const row = await this.prisma.message.update({ where: { id: m.id }, data: { status: 'FAILED', metadata: { ...messageMeta(m), failure_reason: reason } as Prisma.InputJsonValue }, include: MESSAGE_INCLUDE });
            await this.audit.record(ctx, 'message.schedule_failed', { resource_type: 'message', resource_id: m.id, metadata: { channel_id: m.channel_id, reason } });
            const message = serializeMessage(row);
            if (authorId) this.realtime.toMembers([authorId], 'message.scheduled', { channel_id: m.channel_id, message });
            return { status: 'FAILED' as const, reason, message, author_membership_id: authorId };
        };
        if (!author || author.status !== 'ACTIVE') return fail('author_inactive');
        const member = await this.prisma.channelMember.findFirst({ where: { channel_id: channel.id, membership_id: authorId, ...ACTIVE_MEMBER }, select: { id: true } });
        if (!member) return fail('not_member');
        if (channel.status !== 'ACTIVE') return fail('channel_archived');
        let parentAuthorId: string | null = null;
        if (m.parent_message_id) {
            const parent = await this.prisma.message.findUnique({ where: { id: m.parent_message_id }, select: { deleted_at: true, author_membership_id: true } });
            if (!parent || parent.deleted_at) return fail('thread_deleted');
            parentAuthorId = parent.author_membership_id;
        }
        if (m.is_encrypted) {
            if (!channel.is_encrypted && !DM_KINDS.includes(channel.kind)) return fail('encryption_turned_off');
            if (m.key_epoch !== channel.current_key_epoch || (await this.encryption.rotationRequired(channel))) return fail('key_rotated');
        } else if (channel.is_encrypted) {
            return fail('encrypted_conversation');
        }

        const pending = messageMeta(m).pending_mentions ?? { membership_ids: [], broadcast: false };
        const memberIds = await this.access.memberIds(channel.id);
        const mentionIds = pending.membership_ids.filter((id) => memberIds.includes(id));
        const notified = new Set<string>(mentionIds);
        if (pending.broadcast) memberIds.forEach((id) => notified.add(id));
        notified.delete(authorId);
        const notifiedMemberIds = [...notified];
        const now = new Date();
        const meta = { ...messageMeta(m) };
        delete meta.pending_mentions;
        delete meta.failure_reason;
        const sent = await this.prisma.$transaction(async (tx) => {
            const row = await tx.message.update({
                where: { id: m.id },
                data: {
                    status: 'SENT',
                    sent_at: now,
                    // The timeline is ordered by created_at: a delivered message takes its place at the time it went out.
                    created_at: now,
                    expires_at: m.expire_after_seconds ? new Date(now.getTime() + m.expire_after_seconds * 1000) : m.expires_at,
                    metadata: Object.keys(meta).length ? (meta as Prisma.InputJsonValue) : Prisma.DbNull,
                    mentions: {
                        create: [
                            ...mentionIds.map((id) => ({ kind: MessageMentionKind.MEMBER, membership_id: id })),
                            ...(pending.broadcast ? [{ kind: MessageMentionKind.CHANNEL, mentioned_channel_id: channel.id }] : []),
                        ],
                    },
                },
                include: MESSAGE_INCLUDE,
            });
            await this.applySendCounters(tx, { channelId: channel.id, messageId: m.id, authorId, parentId: m.parent_message_id, parentAuthorId, memberIds, mentionIds, notifiedMemberIds, now });
            return row;
        });
        const message = await this.announce(ctx, channel, sent, { notifiedMemberIds, mentionIds, broadcast: pending.broadcast, plain: sent.body_plain });
        this.realtime.toMembers([authorId], 'message.unscheduled', { channel_id: channel.id, message_id: m.id });
        return { status: 'SENT', message };
    }

    /**
     * 12 §11 — a self-destructing message reached its time: text, edit history, reactions, ciphertext and attachments are
     * wiped for everyone. Under an active legal hold it only disappears from view and the content is kept for the hold.
     * Returns the files that belonged only to this message (the caller purges them), or null when nothing was due.
     */
    async expireMessage(messageId: string, held: boolean): Promise<{ organization_id: string; document_ids: string[] } | null> {
        const now = new Date();
        const m = await this.prisma.message.findFirst({
            where: { id: messageId, deleted_at: null, expires_at: { lte: now }, status: { notIn: UNSENT_STATUSES } },
            select: { id: true, organization_id: true, channel_id: true, parent_message_id: true, reply_count: true, author_membership_id: true, attachments: { select: { document_id: true } } },
        });
        if (!m) return null;
        const docIds = [...new Set(m.attachments.map((a) => a.document_id).filter((id): id is string => !!id))];
        const orphans = await this.prisma.$transaction(async (tx) => {
            const claimed = await tx.message.updateMany({
                where: { id: m.id, deleted_at: null },
                data: {
                    deleted_at: now, delete_reason: 'expired', status: 'DELETED', pinned_at: null,
                    ...(!held && { body: '', body_plain: null, body_rich: Prisma.DbNull, ciphertext: null, cipher_iv: null, has_links: false, has_attachments: false, is_edited: false, edited_at: null, metadata: Prisma.DbNull }),
                },
            });
            if (!claimed.count) return null;
            await tx.channelPin.deleteMany({ where: { message_id: m.id } });
            await tx.savedMessage.deleteMany({ where: { message_id: m.id } });
            if (m.parent_message_id) await tx.message.update({ where: { id: m.parent_message_id }, data: { reply_count: { decrement: 1 } } });
            if (held) return [];
            await tx.messageVersion.deleteMany({ where: { message_id: m.id } });
            await tx.messageReaction.deleteMany({ where: { message_id: m.id } });
            await tx.messageLinkPreview.deleteMany({ where: { message_id: m.id } });
            await tx.messageAttachment.deleteMany({ where: { message_id: m.id } });
            if (!docIds.length) return [];
            const stillUsed = new Set((await tx.messageAttachment.findMany({ where: { document_id: { in: docIds } }, select: { document_id: true } })).map((x) => x.document_id));
            return docIds.filter((id) => !stillUsed.has(id));
        });
        if (!orphans) return null;
        const ctx = systemContext(m.organization_id);
        await this.audit.record(ctx, 'message.expired', { resource_type: 'message', resource_id: m.id, metadata: { channel_id: m.channel_id, author_membership_id: m.author_membership_id, legal_hold: held, files: docIds.length } });
        this.events.publish(ctx, { event_key: 'messaging.message.expired', module: ModuleKey.MESSAGING, entity_type: RecordEntityType.MESSAGE, entity_id: m.id, payload: { channel_id: m.channel_id } });
        this.realtime.toChannel(m.channel_id, 'message.deleted', { channel_id: m.channel_id, message_id: m.id, parent_message_id: m.parent_message_id, has_replies: m.reply_count > 0, placeholder: m.reply_count > 0, expired: true });
        return { organization_id: m.organization_id, document_ids: orphans };
    }

    // ------------------------------------------------------------------------------------------------
    // 12 §11 Forwarding
    // ------------------------------------------------------------------------------------------------

    /**
     * Forward a message into other conversations: each gets a copy ("Forwarded from …", same files) and, optionally, the
     * comment right after it. Encrypted and self-destructing messages cannot be forwarded, and nothing is forwarded into
     * an encrypted conversation (the server would have to hold its text). Every target is checked before anything is sent.
     */
    async forward(ctx: OrgContext, messageId: string, dto: ForwardMessageDto) {
        const me = this.access.requireMembership(ctx);
        const src = await this.messageForRead(ctx, messageId);
        if (src.deleted_at) throw new BadRequestException({ message: 'This message was deleted', code: 'message_deleted' });
        if (src.kind !== MessageKind.USER || src.status !== 'SENT') throw new BadRequestException({ message: 'This message cannot be forwarded', code: 'forward_not_allowed' });
        if (src.is_encrypted) throw new BadRequestException({ message: 'End-to-end encrypted messages cannot be forwarded', code: 'encrypted_forward' });
        if (src.expires_at || src.expire_after_seconds) throw new BadRequestException({ message: 'Self-destructing messages cannot be forwarded', code: 'expiring_forward' });
        const srcChannel = await this.prisma.channel.findUniqueOrThrow({ where: { id: src.channel_id }, select: { kind: true, name: true } });

        const targetIds = [...new Set(dto.channel_ids)];
        const targets: (ChannelWithMe & { me: NonNullable<ChannelWithMe['me']> })[] = [];
        for (const id of targetIds) {
            const channel = await this.access.channelForMember(ctx, id);
            this.access.assertCanPost(channel, channel.me);
            await this.access.assertNotRestricted(ctx, id);
            if (channel.is_encrypted) throw new BadRequestException({ message: `${channel.name ? `#${channel.name}` : 'This conversation'} is end-to-end encrypted: messages cannot be forwarded into it`, code: 'encrypted_conversation' });
            targets.push(channel as (typeof targets)[number]);
        }

        const authorName = src.author?.user ? personName(src.author.user) : src.author_user ? personName(src.author_user) : 'Someone';
        // Only a public channel's name is shown: a private conversation's name is not revealed by forwarding from it.
        const forwarded = { author_name: authorName, author_membership_id: src.author_membership_id, channel_label: srcChannel.kind === ChannelKind.PUBLIC && srcChannel.name ? `#${srcChannel.name}` : null, sent_at: (src.sent_at ?? src.created_at).toISOString() };
        const results: SerializedMessage[] = [];
        for (const channel of targets) {
            const now = new Date();
            const memberIds = await this.access.memberIds(channel.id);
            const copy = await this.prisma.$transaction(async (tx) => {
                const row = await tx.message.create({
                    data: {
                        organization_id: ctx.organization_id,
                        channel_id: channel.id,
                        kind: MessageKind.USER,
                        visibility: 'INTERNAL',
                        status: 'SENT',
                        author_membership_id: me,
                        body: src.body,
                        body_rich: src.body_rich ?? undefined,
                        body_plain: src.body_plain,
                        has_links: src.has_links,
                        has_attachments: src.attachments.length > 0,
                        forwarded_from_message_id: src.id,
                        metadata: { forwarded },
                        sent_at: now,
                        attachments: {
                            create: src.attachments.map((a, i) => ({
                                channel_id: channel.id, document_id: a.document_id, kind: a.kind, file_name: a.file_name, mime_type: a.mime_type, size_bytes: a.size_bytes,
                                preview: a.preview ?? undefined, duration_seconds: a.duration_seconds, uploaded_by_user_id: ctx.user_id, sort_order: i,
                            })),
                        },
                        // 12 §24 — the shared records come along (references only: readers still need access to open them).
                        record_shares: { create: src.record_shares.map((r, i) => ({ entity_type: r.entity_type, entity_id: r.entity_id, shared_by_user_id: ctx.user_id, sort_order: i })) },
                    },
                    include: MESSAGE_INCLUDE,
                });
                // Mentions in the forwarded text are not notified again.
                await this.applySendCounters(tx, { channelId: channel.id, messageId: row.id, authorId: me, parentId: null, parentAuthorId: null, memberIds, mentionIds: [], notifiedMemberIds: [], now });
                return row;
            });
            results.push(await this.announce(ctx, channel, copy, { notifiedMemberIds: [], mentionIds: [], broadcast: false, plain: copy.body_plain, forwarded: true }));
            if (dto.comment?.trim()) results.push(await this.post(ctx, channel.id, { body: dto.comment }));
        }
        await this.audit.record(ctx, 'message.forwarded', { resource_type: 'message', resource_id: src.id, metadata: { from_channel_id: src.channel_id, to_channel_ids: targets.map((t) => t.id), comment: !!dto.comment?.trim() } });
        this.events.publish(ctx, { event_key: 'messaging.message.forwarded', module: ModuleKey.MESSAGING, entity_type: RecordEntityType.MESSAGE, entity_id: src.id, payload: { channel_id: src.channel_id, to_channel_ids: targets.map((t) => t.id) } });
        return { data: results };
    }

    async toggleReaction(ctx: OrgContext, messageId: string, emoji: string) {
        const me = this.access.requireMembership(ctx);
        const m = await this.messageForRead(ctx, messageId);
        if (m.deleted_at) throw new BadRequestException({ message: 'This message was deleted', code: 'message_deleted' });
        const channel = await this.access.channelForMember(ctx, m.channel_id);
        this.access.assertNotArchived(channel);
        const settings = await this.access.settings(ctx.organization_id);
        const allowed = (settings as { allowed_reactions?: string[] }).allowed_reactions ?? [];
        if (allowed.length && !allowed.includes(emoji)) throw new BadRequestException({ message: 'This reaction is not allowed in your organization', code: 'reaction_not_allowed' });

        const existing = await this.prisma.messageReaction.findFirst({ where: { message_id: m.id, emoji, membership_id: me } });
        if (existing) {
            await this.prisma.$transaction([
                this.prisma.messageReaction.delete({ where: { id: existing.id } }),
                this.prisma.message.update({ where: { id: m.id }, data: { reaction_count: { decrement: 1 } } }),
            ]);
        } else {
            await this.prisma.$transaction([
                this.prisma.messageReaction.create({ data: { message_id: m.id, emoji, membership_id: me } }),
                this.prisma.message.update({ where: { id: m.id }, data: { reaction_count: { increment: 1 } } }),
            ]);
        }
        const fresh = await this.prisma.message.findUniqueOrThrow({ where: { id: m.id }, include: MESSAGE_INCLUDE });
        const serialized = serializeMessage(fresh);
        this.audit.recordAsync(ctx, existing ? 'message.reaction_removed' : 'message.reaction_added', { resource_type: 'message', resource_id: m.id, metadata: { emoji } });
        this.events.publish(ctx, { event_key: existing ? 'messaging.reaction.removed' : 'messaging.reaction.added', module: ModuleKey.MESSAGING, entity_type: RecordEntityType.MESSAGE, entity_id: m.id, payload: { channel_id: m.channel_id, emoji, author_membership_id: m.author_membership_id } });
        this.realtime.toChannel(m.channel_id, 'reaction.updated', { channel_id: m.channel_id, message_id: m.id, parent_message_id: m.parent_message_id, reactions: serialized.reactions });
        return { added: !existing, reactions: serialized.reactions };
    }

    async pin(ctx: OrgContext, messageId: string, pinned: boolean) {
        const me = this.access.requireMembership(ctx);
        const m = await this.messageForRead(ctx, messageId);
        if (m.deleted_at) throw new BadRequestException({ message: 'This message was deleted', code: 'message_deleted' });
        const channel = await this.access.channelForMember(ctx, m.channel_id);
        this.access.assertNotArchived(channel);
        if (pinned) {
            await this.prisma.$transaction([
                this.prisma.channelPin.upsert({ where: { channel_id_message_id: { channel_id: m.channel_id, message_id: m.id } }, update: {}, create: { channel_id: m.channel_id, message_id: m.id, pinned_by_membership_id: me } }),
                this.prisma.message.update({ where: { id: m.id }, data: { pinned_at: new Date() } }),
            ]);
        } else {
            await this.prisma.$transaction([
                this.prisma.channelPin.deleteMany({ where: { channel_id: m.channel_id, message_id: m.id } }),
                this.prisma.message.update({ where: { id: m.id }, data: { pinned_at: null } }),
            ]);
        }
        const fresh = await this.prisma.message.findUniqueOrThrow({ where: { id: m.id }, include: MESSAGE_INCLUDE });
        await this.audit.record(ctx, pinned ? 'message.pinned' : 'message.unpinned', { resource_type: 'message', resource_id: m.id, metadata: { channel_id: m.channel_id } });
        this.events.publish(ctx, { event_key: pinned ? 'messaging.message.pinned' : 'messaging.message.unpinned', module: ModuleKey.MESSAGING, entity_type: RecordEntityType.MESSAGE, entity_id: m.id, payload: { channel_id: m.channel_id } });
        this.realtime.toChannel(m.channel_id, 'message.updated', { channel_id: m.channel_id, message: serializeMessage(fresh) });
        return (await this.withSaved(ctx, [fresh]))[0];
    }

    async pins(ctx: OrgContext, channelId: string) {
        await this.access.channelForRead(ctx, channelId);
        const pins = await this.prisma.channelPin.findMany({ where: { channel_id: channelId, message: { deleted_at: null } }, include: { message: { include: MESSAGE_INCLUDE } }, orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }] });
        return { data: await this.withSaved(ctx, pins.map((p) => p.message)) };
    }

    // ------------------------------------------------------------------------------------------------
    // Personal state: saved, read, drafts, threads & mentions inboxes
    // ------------------------------------------------------------------------------------------------

    async save(ctx: OrgContext, messageId: string, dto: SaveMessageDto, saved: boolean) {
        const me = this.access.requireMembership(ctx);
        const m = await this.messageForRead(ctx, messageId);
        if (saved) {
            await this.prisma.savedMessage.upsert({
                where: { membership_id_message_id: { membership_id: me, message_id: m.id } },
                update: { note: dto.note ?? undefined },
                create: { membership_id: me, message_id: m.id, note: dto.note ?? null },
            });
        } else {
            await this.prisma.savedMessage.deleteMany({ where: { membership_id: me, message_id: m.id } });
        }
        this.audit.recordAsync(ctx, saved ? 'message.saved' : 'message.unsaved', { resource_type: 'message', resource_id: m.id });
        this.realtime.toMembers([me], 'saved.updated', { message_id: m.id, is_saved: saved });
        return { message_id: m.id, is_saved: saved };
    }

    async savedList(ctx: OrgContext, query: InboxQuery) {
        const me = this.access.requireMembership(ctx);
        const rows = await this.prisma.savedMessage.findMany({
            where: { membership_id: me, message: { deleted_at: null, channel: this.access.readableWhere(ctx) } },
            include: { message: { include: { ...MESSAGE_INCLUDE, channel: { select: { id: true, name: true, kind: true, slug: true } } } } },
            orderBy: { created_at: 'desc' },
            take: query.limit,
        });
        return { data: rows.map((r) => ({ id: r.id, note: r.note, saved_at: r.created_at, message: { ...serializeMessage(r.message, { is_saved: true }), channel: r.message.channel } })) };
    }

    async markRead(ctx: OrgContext, channelId: string, dto: MarkReadDto) {
        const me = this.access.requireMembership(ctx);
        const channel = await this.access.channelForRead(ctx, channelId);
        if (!channel.me) return { channel_id: channelId, unread_count: 0, mention_count: 0 };
        const last = dto.message_id
            ? await this.prisma.message.findFirst({ where: { id: dto.message_id, channel_id: channelId }, select: { id: true } })
            : await this.prisma.message.findFirst({ where: { channel_id: channelId, parent_message_id: null }, orderBy: { created_at: 'desc' }, select: { id: true } });
        const now = new Date();
        await this.prisma.$transaction([
            this.prisma.channelReadState.upsert({
                where: { channel_id_membership_id: { channel_id: channelId, membership_id: me } },
                update: { last_read_message_id: last?.id ?? null, last_read_at: now, unread_count: 0, mention_count: 0, marked_unread_from_id: null },
                create: { channel_id: channelId, membership_id: me, last_read_message_id: last?.id ?? null, last_read_at: now },
            }),
            this.prisma.messageMention.updateMany({ where: { membership_id: me, read_at: null, message: { channel_id: channelId } }, data: { read_at: now } }),
            this.prisma.channelMember.update({ where: { id: channel.me.id }, data: { last_viewed_at: now } }),
        ]);
        this.realtime.toMembers([me], 'read', { channel_id: channelId, last_read_message_id: last?.id ?? null, unread_count: 0, mention_count: 0 });
        return { channel_id: channelId, last_read_message_id: last?.id ?? null, unread_count: 0, mention_count: 0 };
    }

    async markThreadRead(ctx: OrgContext, rootId: string) {
        const me = this.access.requireMembership(ctx);
        const root = await this.messageForRead(ctx, rootId);
        await this.prisma.messageThreadFollower.updateMany({ where: { root_message_id: root.id, membership_id: me }, data: { last_read_at: new Date() } });
        await this.prisma.messageMention.updateMany({ where: { membership_id: me, read_at: null, message: { parent_message_id: root.id } }, data: { read_at: new Date() } });
        return { success: true };
    }

    async follow(ctx: OrgContext, rootId: string, follow: boolean) {
        const me = this.access.requireMembership(ctx);
        const root = await this.messageForRead(ctx, rootId);
        if (follow) {
            await this.prisma.messageThreadFollower.upsert({
                where: { root_message_id_membership_id: { root_message_id: root.id, membership_id: me } },
                update: { muted: false },
                create: { root_message_id: root.id, membership_id: me, source: 'manual', last_read_at: new Date() },
            });
        } else {
            await this.prisma.messageThreadFollower.deleteMany({ where: { root_message_id: root.id, membership_id: me } });
        }
        return { following: follow };
    }

    async threadsInbox(ctx: OrgContext, query: InboxQuery) {
        const me = this.access.requireMembership(ctx);
        const rows = await this.prisma.messageThreadFollower.findMany({
            where: { membership_id: me, muted: false, root_message: { reply_count: { gt: 0 }, channel: this.access.readableWhere(ctx) } },
            include: { root_message: { include: { ...MESSAGE_INCLUDE, channel: { select: { id: true, name: true, kind: true, slug: true } } } } },
            orderBy: { root_message: { last_reply_at: 'desc' } },
            take: query.limit,
        });
        const items = await Promise.all(
            rows.map(async (r) => {
                const lastReplies = await this.prisma.message.findMany({ where: { parent_message_id: r.root_message_id, deleted_at: null, status: { notIn: UNSENT_STATUSES } }, include: MESSAGE_INCLUDE, orderBy: { created_at: 'desc' }, take: 2 });
                const unread = !!r.root_message.last_reply_at && (!r.last_read_at || r.root_message.last_reply_at > r.last_read_at);
                return { root: { ...serializeMessage(r.root_message), channel: r.root_message.channel }, last_replies: lastReplies.reverse().map((m) => serializeMessage(m)), unread, last_read_at: r.last_read_at };
            }),
        );
        return { data: query.unread ? items.filter((i) => i.unread) : items };
    }

    async mentionsInbox(ctx: OrgContext, query: InboxQuery) {
        const me = this.access.requireMembership(ctx);
        const rows = await this.prisma.messageMention.findMany({
            where: {
                membership_id: me,
                kind: MessageMentionKind.MEMBER,
                ...(query.unread && { read_at: null }),
                message: { deleted_at: null, channel: this.access.readableWhere(ctx) },
            },
            include: { message: { include: { ...MESSAGE_INCLUDE, channel: { select: { id: true, name: true, kind: true, slug: true } } } } },
            orderBy: { created_at: 'desc' },
            take: query.limit,
        });
        return { data: rows.map((r) => ({ id: r.id, read_at: r.read_at, created_at: r.created_at, message: { ...serializeMessage(r.message), channel: r.message.channel } })) };
    }

    async markMentionsRead(ctx: OrgContext) {
        const me = this.access.requireMembership(ctx);
        const res = await this.prisma.messageMention.updateMany({ where: { membership_id: me, read_at: null }, data: { read_at: new Date() } });
        return { updated: res.count };
    }

    async getDraft(ctx: OrgContext, channelId: string, threadRootId?: string) {
        const me = this.access.requireMembership(ctx);
        await this.access.channelForRead(ctx, channelId);
        const d = await this.prisma.messageDraft.findFirst({ where: { channel_id: channelId, membership_id: me, thread_root_message_id: threadRootId ?? null } });
        if (!d) return null;
        const { ciphertext, cipher_iv, ...rest } = d;
        return { ...rest, encrypted: d.is_encrypted && ciphertext ? { ciphertext: toB64(ciphertext), iv: toB64(cipher_iv), epoch: d.key_epoch } : null };
    }

    async saveDraft(ctx: OrgContext, channelId: string, dto: SaveDraftDto) {
        const me = this.access.requireMembership(ctx);
        const channel = await this.access.channelForMember(ctx, channelId);
        const threadRoot = dto.thread_root_message_id ?? null;
        const existing = await this.prisma.messageDraft.findFirst({ where: { channel_id: channelId, membership_id: me, thread_root_message_id: threadRoot } });
        const enc = dto.encrypted;
        // 12 §56 — drafts in encrypted conversations are encrypted too; plain text is refused there.
        if (channel.is_encrypted && dto.body.trim()) throw new BadRequestException({ message: 'Drafts in an encrypted conversation are encrypted', code: 'encrypted_conversation' });
        if (enc) await this.encryption.assertDraftable(ctx, channel, enc.epoch);
        if (!enc && !dto.body.trim()) {
            if (existing) await this.prisma.messageDraft.delete({ where: { id: existing.id } });
            return null;
        }
        if (threadRoot) {
            const root = await this.prisma.message.findFirst({ where: { id: threadRoot, channel_id: channelId }, select: { id: true } });
            if (!root) throw new NotFoundException({ message: 'Thread not found', code: 'thread_not_found' });
        }
        const content = enc
            ? { body: '', is_encrypted: true, ciphertext: fromB64(enc.ciphertext), cipher_iv: fromB64(enc.iv), key_epoch: enc.epoch }
            : { body: dto.body, is_encrypted: false, ciphertext: null, cipher_iv: null, key_epoch: null };
        const saved = existing
            ? await this.prisma.messageDraft.update({ where: { id: existing.id }, data: content })
            : await this.prisma.messageDraft.create({ data: { channel_id: channelId, membership_id: me, thread_root_message_id: threadRoot, ...content } });
        const { ciphertext: _c, cipher_iv: _i, ...rest } = saved;
        return { ...rest, encrypted: enc ? { ciphertext: enc.ciphertext, iv: enc.iv, epoch: enc.epoch } : null };
    }

    async deleteDraft(ctx: OrgContext, channelId: string, threadRootId?: string) {
        const me = this.access.requireMembership(ctx);
        await this.prisma.messageDraft.deleteMany({ where: { channel_id: channelId, membership_id: me, thread_root_message_id: threadRootId ?? null } });
        return { success: true };
    }

    async drafts(ctx: OrgContext) {
        const me = this.access.requireMembership(ctx);
        const rows = await this.prisma.messageDraft.findMany({
            where: { membership_id: me, channel: this.access.readableWhere(ctx) },
            include: { channel: { select: { id: true, name: true, kind: true, slug: true } } },
            omit: { ciphertext: true, cipher_iv: true },
            orderBy: { updated_at: 'desc' },
            take: 100,
        });
        return { data: rows };
    }

    // ------------------------------------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------------------------------------

    /** Message in a channel the caller may read (404 otherwise, so ids in private channels do not leak). */
    async messageForRead(ctx: OrgContext, messageId: string): Promise<MessageRow> {
        const m = await this.prisma.message.findFirst({
            // Unsent (scheduled) messages exist only for their author.
            where: { id: messageId, organization_id: ctx.organization_id, channel: this.access.readableWhere(ctx), OR: [{ status: { notIn: UNSENT_STATUSES } }, { author_membership_id: ctx.membership_id ?? '-' }] },
            include: MESSAGE_INCLUDE,
        });
        if (!m) throw new NotFoundException({ message: 'Message not found', code: 'message_not_found' });
        return m;
    }

    private async withSaved(ctx: OrgContext, rows: MessageRow[]) {
        if (!rows.length) return [];
        const saved = ctx.membership_id
            ? new Set((await this.prisma.savedMessage.findMany({ where: { membership_id: ctx.membership_id, message_id: { in: rows.map((r) => r.id) } }, select: { message_id: true } })).map((s) => s.message_id))
            : new Set<string>();
        return rows.map((r) => serializeMessage(r, { is_saved: saved.has(r.id) }));
    }

    private async validMentionIds(ctx: OrgContext, ids: string[]) {
        if (!ids.length) return [];
        const rows = await this.prisma.membership.findMany({ where: { id: { in: ids }, organization_id: ctx.organization_id, status: 'ACTIVE' }, select: { id: true } });
        return rows.map((r) => r.id);
    }

    private async assertBroadcastAllowed(ctx: OrgContext, channel: ChannelWithMe) {
        if (channel.kind === 'DIRECT' || channel.kind === 'GROUP_DIRECT') return;
        const settings = await this.access.settings(ctx.organization_id);
        const policy = settings.broadcast_mention_policy;
        if (policy === 'everyone' || ctx.can('messaging.channels.manage')) return;
        const role = channel.me?.role;
        if (policy === 'admins' && (role === 'OWNER' || role === 'ADMIN')) return;
        if (policy === 'owners' && role === 'OWNER') return;
        throw new ForbiddenException({ message: 'Only channel admins can notify everyone with @channel / @here', code: 'broadcast_mention_denied' });
    }

    /** Ids of channel members (for socket room joins). */
    activeMemberIds(channelId: string) {
        return this.prisma.channelMember.findMany({ where: { channel_id: channelId, ...ACTIVE_MEMBER, membership_id: { not: null } }, select: { membership_id: true } });
    }
}
