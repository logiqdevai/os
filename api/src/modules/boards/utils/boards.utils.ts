import { Board, BoardGeneralAccess, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { MEMBER_SUMMARY_SELECT } from '@/shared/constants/person-select';
import { profilePhotoUrl } from '@/shared/media/media-urls';
import { MemberSummary } from '../interfaces/boards.interface';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** Member summaries by membership id (boards store plain membership ids, 21 §22); the photo goes out as its public URL. */
export async function membersById(prisma: PrismaService, ids: (string | null | undefined)[]): Promise<Map<string, MemberSummary>> {
    const unique = [...new Set(ids.filter((v): v is string => !!v))];
    if (!unique.length) return new Map();
    const rows = await prisma.membership.findMany({ where: { id: { in: unique } }, select: MEMBER_SUMMARY_SELECT });
    return new Map(rows.map((r) => [r.id, toMemberSummary(r)]));
}

/** A membership row (MEMBER_SUMMARY_SELECT) as a summary: `profile_photo_key` becomes `profile_photo_url`. */
export function toMemberSummary(r: { id: string; job_title: string | null; user: { id: string; email: string; display_name: string | null; first_name: string | null; last_name: string | null; profile_photo_key: string | null } }): MemberSummary {
    const { profile_photo_key, ...user } = r.user;
    return { id: r.id, job_title: r.job_title, user: { ...user, profile_photo_url: profilePhotoUrl(profile_photo_key) } };
}

export const memberName = (m: MemberSummary | undefined | null) =>
    m ? (m.user.display_name || [m.user.first_name, m.user.last_name].filter(Boolean).join(' ') || m.user.email) : 'Someone';

/** UI label of the three visibility states (21 §12). */
export function visibilityOf(board: Pick<Board, 'general_access'>, shareCount: number): 'private' | 'shared' | 'organization' {
    if (board.general_access === BoardGeneralAccess.ORGANIZATION) return 'organization';
    return shareCount > 0 ? 'shared' : 'private';
}

/** App deep link of a board (21 §19). */
export const boardLink = (boardId: string, opts: { page?: string; node?: string } = {}) => {
    const q = new URLSearchParams();
    if (opts.page) q.set('page', opts.page);
    if (opts.node) q.set('node', opts.node);
    const qs = q.toString();
    return `/boards/${boardId}${qs ? `?${qs}` : ''}`;
};

/** Parse "#RRGGBB" (or RGB) to 0–1 floats; null when not a hex colour. */
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return null;
    const v = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
    return { r: parseInt(v.slice(0, 2), 16) / 255, g: parseInt(v.slice(2, 4), 16) / 255, b: parseInt(v.slice(4, 6), 16) / 255 };
}

/**
 * Delete a trashed board for good: the row (pages, versions, comments, shares, links … cascade) and the platform rows
 * that point at it by entity type (tags, custom field values, notes, record links). Used by the shared trash ("Delete
 * forever", the daily clean-up after the Boards trash period) and by the owner's own "Delete forever".
 */
export async function purgeTrashedBoard(db: Prisma.TransactionClient, row: { id: string; organization_id: string }) {
    const where = { entity_type: RecordEntityType.BOARD, entity_id: row.id };
    await db.tagging.deleteMany({ where });
    await db.customFieldValue.deleteMany({ where });
    await db.crmNote.deleteMany({ where });
    await db.boardRecordLink.deleteMany({ where });
    await db.calendarEventLink.deleteMany({ where });
    await db.commMessageLink.deleteMany({ where });
    await db.taskLink.deleteMany({ where });
    await db.wikiPageLink.deleteMany({ where });
    await db.documentAttachment.deleteMany({ where });
    await db.board.deleteMany({ where: { id: row.id, organization_id: row.organization_id } });
}

/** Name shown on versions and activity for the caller. */
export async function callerName(prisma: PrismaService, ctx: OrgContext) {
    if (!ctx.membership_id) return ctx.service_account_id ? 'Service account' : 'API';
    return memberName((await membersById(prisma, [ctx.membership_id])).get(ctx.membership_id));
}
