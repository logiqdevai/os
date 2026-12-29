import { BadRequestException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { DocumentSource, MessageAttachmentKind, ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { DocumentsService, IncomingFile } from '@/modules/files/services/documents.service';
import { MessagingAccessService, personName } from './messaging-access.service';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';
import { UNSENT_STATUSES } from '../utils/message-status.utils';
import { MessagesService } from './messages.service';

/** Attachment kind from the MIME type (12 §22). */
export function attachmentKind(mime: string | null | undefined, filename = ''): MessageAttachmentKind {
    const m = (mime ?? '').toLowerCase();
    const ext = filename.toLowerCase().split('.').pop() ?? '';
    if (m.startsWith('image/')) return MessageAttachmentKind.IMAGE;
    if (m === 'application/pdf') return MessageAttachmentKind.PDF;
    if (m.startsWith('video/')) return MessageAttachmentKind.VIDEO;
    if (m.startsWith('audio/')) return MessageAttachmentKind.AUDIO;
    if (/spreadsheet|excel|csv/.test(m) || ['xls', 'xlsx', 'csv', 'ods'].includes(ext)) return MessageAttachmentKind.SPREADSHEET;
    if (/presentation|powerpoint/.test(m) || ['ppt', 'pptx', 'key', 'odp'].includes(ext)) return MessageAttachmentKind.PRESENTATION;
    if (/zip|compressed|tar|rar|7z/.test(m) || ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return MessageAttachmentKind.ARCHIVE;
    if (/word|document|text\//.test(m) || ['doc', 'docx', 'odt', 'txt', 'md', 'rtf'].includes(ext)) return MessageAttachmentKind.DOCUMENT;
    return MessageAttachmentKind.OTHER;
}

/**
 * Files in messages (12 §22, §45). Bytes, versions and storage belong to 17 Documents: uploads go through
 * DocumentsService.attachToEntity (CHANNEL record, authorized by the channel's posting rules), the message then links
 * the document with a MessageAttachment row. Downloads get a short-lived signed URL after the channel read check.
 */
@Injectable()
export class MessagingAttachmentsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: MessagingAccessService,
        private readonly documents: DocumentsService,
        private readonly audit: AuditService,
        private readonly messages: MessagesService,
    ) { }

    /**
     * Edit my message with new text and / or new content for its snippets (text files), for agents (MCP) that cannot
     * upload: each snippet is stored as a new file in the channel, then the message edit swaps it in (same checks as
     * PATCH /messaging/messages/:id). Not for encrypted messages: their files are encrypted in the browser.
     */
    async editWithSnippets(ctx: OrgContext, messageId: string, input: { body?: string; snippets?: { attachment_id: string; content: string; file_name?: string }[] }) {
        const m = await this.messages.findOne(ctx, messageId);
        if (m.is_encrypted) throw new BadRequestException({ message: 'Encrypted messages can only be edited in the app', code: 'encrypted_edit_unsupported' });
        const replace_attachments = [];
        for (const s of input.snippets ?? []) {
            const current = m.attachments.find((a) => a.id === s.attachment_id);
            if (!current) throw new NotFoundException({ message: 'That file is not part of this message', code: 'attachment_not_found' });
            const name = s.file_name?.trim() || current.file_name;
            const up = await this.upload(ctx, m.channel_id, { buffer: Buffer.from(s.content, 'utf8'), originalname: name, mimetype: 'text/plain' });
            replace_attachments.push({ attachment_id: current.id, document_id: up.document_id, file_name: up.file_name, mime_type: up.mime_type ?? undefined, size_bytes: up.size_bytes });
        }
        return this.messages.edit(ctx, messageId, { body: input.body ?? m.body, replace_attachments });
    }

    async upload(ctx: OrgContext, channelId: string, file: IncomingFile | undefined) {
        if (!file?.buffer?.length) throw new BadRequestException({ message: 'Choose a file (multipart field "file")', code: 'file_required' });
        const channel = await this.access.channelForMember(ctx, channelId);
        this.access.assertCanPost(channel, channel.me);
        await this.access.assertNotRestricted(ctx, channelId);
        const settings = await this.access.settings(ctx.organization_id);
        const policy = (settings.file_policy ?? {}) as { max_file_size_bytes?: number; blocked_extensions?: string[] };
        if (policy.max_file_size_bytes && file.buffer.length > policy.max_file_size_bytes) {
            throw new PayloadTooLargeException({ message: `Files in messages can be at most ${Math.round(policy.max_file_size_bytes / 1048576)} MB`, code: 'file_too_large' });
        }
        const ext = (file.originalname.split('.').pop() ?? '').toLowerCase();
        if (policy.blocked_extensions?.map((e) => e.replace(/^\./, '').toLowerCase()).includes(ext)) throw new BadRequestException({ message: `.${ext} files are not allowed in messages`, code: 'file_type_blocked' });
        const doc = await this.documents.attachToEntity(ctx, {
            buffer: file.buffer,
            filename: file.originalname || 'file',
            mimetype: file.mimetype || 'application/octet-stream',
            entity_type: RecordEntityType.CHANNEL,
            entity_id: channelId,
            project_id: channel.project_id ?? undefined,
            role: 'message_attachment',
            source: DocumentSource.UPLOAD,
            source_module: ModuleKey.MESSAGING,
            authorized_by_module: true,
        });
        return {
            document_id: doc.id,
            file_name: file.originalname || 'file',
            mime_type: file.mimetype || null,
            size_bytes: file.buffer.length,
            kind: attachmentKind(file.mimetype, file.originalname),
        };
    }

    /** Signed URL for an attachment of a message the caller can read (inline for previews, attachment for download). */
    async url(ctx: OrgContext, attachmentId: string, disposition: 'inline' | 'attachment') {
        const att = await this.prisma.messageAttachment.findFirst({
            where: { id: attachmentId, message: { organization_id: ctx.organization_id, deleted_at: null, channel: this.access.readableWhere(ctx), OR: [{ status: { notIn: UNSENT_STATUSES } }, { author_membership_id: ctx.membership_id ?? '-' }] } },
            select: { id: true, document_id: true, channel_id: true, message_id: true, file_name: true },
        });
        if (!att) throw new NotFoundException({ message: 'File not found', code: 'attachment_not_found' });
        const res = await this.documents.issueRecordDownloadUrl(ctx.organization_id, att.document_id, disposition);
        if (disposition === 'attachment') this.audit.recordAsync(ctx, 'message.attachment_downloaded', { resource_type: 'message', resource_id: att.message_id, metadata: { attachment_id: att.id, document_id: att.document_id, channel_id: att.channel_id } });
        return res;
    }

    /** Files shared in a channel (newest first). */
    async channelFiles(ctx: OrgContext, channelId: string, limit = 50) {
        await this.access.channelForRead(ctx, channelId);
        const rows = await this.prisma.messageAttachment.findMany({
            where: { channel_id: channelId, message: { deleted_at: null, status: { notIn: UNSENT_STATUSES } } },
            orderBy: { created_at: 'desc' },
            take: Math.min(200, limit),
            select: { id: true, message_id: true, document_id: true, kind: true, file_name: true, mime_type: true, size_bytes: true, created_at: true, message: { select: { parent_message_id: true, author: { select: { id: true, user: { select: USER_SUMMARY_SELECT } } } } } },
        });
        return {
            data: rows.map(({ message, ...f }) => ({
                ...f,
                parent_message_id: message.parent_message_id,
                author: message.author ? { membership_id: message.author.id, name: personName(message.author.user) } : null,
            })),
        };
    }
}
