import { MessageAttachmentKind } from 'generated/prisma';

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
