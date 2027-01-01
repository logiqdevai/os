import { Prisma, RecordEntityType } from 'generated/prisma';
import { UUID_PATTERN } from '@/shared/utils/uuid/uuid.utils';

/** Plain text from markdown (for excerpts, word counts and search snippets). */
export function markdownToText(md: string | null | undefined): string {
    if (!md) return '';
    return md
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`([^`]*)`/g, '$1')
        .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
        .replace(/\[\[([^\]]+)]]/g, '$1')
        .replace(/\[([^\]]*)]\([^)]*\)/g, '$1')
        .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
        .replace(/[*_~]{1,3}/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

export const excerptOf = (md: string | null | undefined, max = 220) => {
    const text = markdownToText(md);
    return text.length > max ? `${text.slice(0, max - 1)}…` : text || null;
};

export const wordCount = (md: string | null | undefined) => {
    const text = markdownToText(md);
    return text ? text.split(' ').length : 0;
};

/** Page references inside markdown: `/docs/pages/<id>` links and `[[Page title]]` wiki links. */
export function parsePageRefs(md: string | null | undefined): { ids: string[]; titles: string[] } {
    if (!md) return { ids: [], titles: [] };
    const ids = new Set<string>();
    const titles = new Set<string>();
    for (const m of md.matchAll(new RegExp(`/docs/pages/(${UUID_PATTERN})`, 'gi'))) ids.add(m[1].toLowerCase());
    for (const m of md.matchAll(/\[\[([^\]|]{1,200})(?:\|[^\]]*)?]]/g)) titles.add(m[1].trim());
    return { ids: [...ids], titles: [...titles] };
}

/** Document ids of the page's inline images: `![alt](attachment:<document_id>)` (15 §2, uploaded via POST /docs/pages/:id/attachments). */
export function parseAttachmentRefs(md: string | null | undefined): string[] {
    if (!md) return [];
    return [...new Set([...md.matchAll(new RegExp(`\\(attachment:(${UUID_PATTERN})\\)`, 'gi'))].map((m) => m[1].toLowerCase()))];
}

/**
 * Platform rows that point at wiki pages by entity type + id (tags, custom field values, notes, record links,
 * attachments). The shared trash removes them for the purged record itself; a page purge also takes its sub-pages
 * (and a space purge its pages), so their rows go here.
 */
export async function removePageReferences(db: Prisma.TransactionClient, ids: string[]) {
    if (!ids.length) return;
    const where = { entity_type: RecordEntityType.WIKI_PAGE, entity_id: { in: ids } };
    await db.tagging.deleteMany({ where });
    await db.customFieldValue.deleteMany({ where });
    await db.crmNote.deleteMany({ where });
    await db.boardRecordLink.deleteMany({ where });
    await db.calendarEventLink.deleteMany({ where });
    await db.commMessageLink.deleteMany({ where });
    await db.taskLink.deleteMany({ where });
    await db.wikiPageLink.deleteMany({ where });
    await db.documentAttachment.deleteMany({ where });
}
