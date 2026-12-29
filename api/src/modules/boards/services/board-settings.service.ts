import { Injectable } from '@nestjs/common';
import { BoardGeneralAccess, BoardRole } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { UpdateBoardSettingsDto } from '../dto/boards.dto';

const DEFAULTS = {
    allow_organization_wide_boards: true,
    default_general_access: BoardGeneralAccess.RESTRICTED,
    default_general_access_role: BoardRole.VIEWER,
    checkpoint_retention_days: 90,
    max_board_bytes: 52428800,
    max_editors_per_board: 50,
};

/** 21 §12, §13 — organization Boards policy (one row; defaults when none). */
@Injectable()
export class BoardSettingsService {
    constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) { }

    async get(ctx: Pick<OrgContext, 'organization_id'>) {
        const row = await this.prisma.boardSettings.findUnique({ where: { organization_id: ctx.organization_id } });
        return row ? { ...DEFAULTS, ...row } : { ...DEFAULTS, organization_id: ctx.organization_id };
    }

    async update(ctx: OrgContext, dto: UpdateBoardSettingsDto) {
        const before = await this.get(ctx);
        const row = await this.prisma.$transaction(async (tx) => {
            const saved = await tx.boardSettings.upsert({
                where: { organization_id: ctx.organization_id },
                create: { organization_id: ctx.organization_id, ...dto, updated_by_membership_id: ctx.membership_id },
                update: { ...dto, updated_by_membership_id: ctx.membership_id },
            });
            await this.audit.record(ctx, 'board.settings_changed', { resource_type: 'board_settings', resource_id: saved.id, metadata: { before, after: dto } }, tx);
            return saved;
        });
        return { ...DEFAULTS, ...row };
    }
}
