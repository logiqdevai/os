import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { CreateNotificationKeywordDto, UpdateNotificationKeywordDto } from './dto/notification-keyword.dto';

/** At most this many keywords per member (each new message is matched against all of them). */
export const MAX_KEYWORDS_PER_MEMBER = 50;

const SELECT = { id: true, keyword: true, match_whole_word: true, case_sensitive: true, is_enabled: true, disabled_until: true, created_at: true, updated_at: true } satisfies Prisma.NotificationKeywordSelect;

/**
 * 14 §6, 12 §32 — the caller's keyword subscriptions. Own rows only: a member never reads or edits someone else's
 * keywords, so every query filters by the caller's membership. Matching runs in NotificationKeywordMatcher.
 */
@Injectable()
export class NotificationKeywordsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
    ) { }

    private me(ctx: OrgContext) {
        if (!ctx.membership_id) throw new ForbiddenException({ message: 'Only organization members can subscribe to keywords', code: 'preferences_require_membership' });
        return ctx.membership_id;
    }

    async list(ctx: OrgContext) {
        const membership_id = this.me(ctx);
        const rows = await this.prisma.notificationKeyword.findMany({ where: { organization_id: ctx.organization_id, membership_id }, orderBy: { keyword: 'asc' }, select: SELECT });
        return { data: rows.map((r) => this.decorate(r)), limit: MAX_KEYWORDS_PER_MEMBER };
    }

    async create(ctx: OrgContext, dto: CreateNotificationKeywordDto) {
        const membership_id = this.me(ctx);
        const keyword = this.clean(dto.keyword);
        const count = await this.prisma.notificationKeyword.count({ where: { membership_id } });
        if (count >= MAX_KEYWORDS_PER_MEMBER) throw new BadRequestException({ message: `You can have up to ${MAX_KEYWORDS_PER_MEMBER} keywords`, code: 'keyword_limit_reached' });
        await this.assertUnique(membership_id, keyword);
        const row = await this.prisma.notificationKeyword.create({
            data: {
                organization_id: ctx.organization_id, membership_id, keyword,
                match_whole_word: dto.match_whole_word ?? true, case_sensitive: dto.case_sensitive ?? false, is_enabled: dto.is_enabled ?? true,
                disabled_until: dto.disabled_until ? new Date(dto.disabled_until) : null,
            },
            select: SELECT,
        });
        this.audit.recordAsync(ctx, 'notifications.keyword.created', { resource_type: 'notification_keyword', resource_id: row.id, metadata: { keyword } });
        return this.decorate(row);
    }

    async update(ctx: OrgContext, id: string, dto: UpdateNotificationKeywordDto) {
        const before = await this.own(ctx, id);
        const keyword = dto.keyword !== undefined ? this.clean(dto.keyword) : undefined;
        if (keyword !== undefined && keyword !== before.keyword) await this.assertUnique(before.membership_id, keyword);
        const row = await this.prisma.notificationKeyword.update({
            where: { id },
            data: {
                ...(keyword !== undefined && { keyword }),
                ...(dto.match_whole_word !== undefined && { match_whole_word: dto.match_whole_word }),
                ...(dto.case_sensitive !== undefined && { case_sensitive: dto.case_sensitive }),
                ...(dto.is_enabled !== undefined && { is_enabled: dto.is_enabled }),
                ...(dto.disabled_until !== undefined && { disabled_until: dto.disabled_until ? new Date(dto.disabled_until) : null }),
            },
            select: SELECT,
        });
        this.audit.recordAsync(ctx, 'notifications.keyword.updated', { resource_type: 'notification_keyword', resource_id: id, metadata: { before: { keyword: before.keyword, is_enabled: before.is_enabled, disabled_until: before.disabled_until }, after: dto } });
        return this.decorate(row);
    }

    async remove(ctx: OrgContext, id: string) {
        const before = await this.own(ctx, id);
        await this.prisma.notificationKeyword.delete({ where: { id } });
        this.audit.recordAsync(ctx, 'notifications.keyword.deleted', { resource_type: 'notification_keyword', resource_id: id, metadata: { keyword: before.keyword } });
        return { success: true };
    }

    private async own(ctx: OrgContext, id: string) {
        const row = await this.prisma.notificationKeyword.findFirst({ where: { id, organization_id: ctx.organization_id, membership_id: this.me(ctx) } });
        if (!row) throw new NotFoundException({ message: 'Keyword not found', code: 'keyword_not_found' });
        return row;
    }

    private clean(keyword: string) {
        const k = keyword.replace(/\s+/g, ' ').trim();
        if (k.length < 2) throw new BadRequestException({ message: 'Use at least 2 characters', code: 'keyword_too_short', field: 'keyword' });
        return k;
    }

    private async assertUnique(membership_id: string, keyword: string) {
        const dup = await this.prisma.notificationKeyword.findFirst({ where: { membership_id, keyword: { equals: keyword, mode: 'insensitive' } }, select: { id: true } });
        if (dup) throw new ConflictException({ message: `You already follow "${keyword}"`, code: 'keyword_exists', field: 'keyword' });
    }

    /** `active` = matches new messages right now (enabled and not paused). */
    private decorate<T extends { is_enabled: boolean; disabled_until: Date | null }>(r: T) {
        return { ...r, active: r.is_enabled && (!r.disabled_until || r.disabled_until <= new Date()) };
    }
}
