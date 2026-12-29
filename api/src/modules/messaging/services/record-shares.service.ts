import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { DocsAccessService } from '@/modules/docs/docs-access.service';
import type { RecordShareInputDto } from '../dto/message.dto';

/**
 * 12 §24 — business records shared into messages. Only the reference is stored: every reader's browser loads the record
 * through the normal API with their own permissions, so a share never reveals a record to someone who cannot open it.
 * The sender must be able to read what they share.
 */
@Injectable()
export class MessageRecordSharesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly docsAccess: DocsAccessService,
    ) { }

    /** Dedupes, checks the types and that the sender can read each record. Returns the rows to create (in order). */
    async validate(ctx: OrgContext, shares: RecordShareInputDto[]): Promise<Prisma.MessageRecordShareCreateWithoutMessageInput[]> {
        const seen = new Set<string>();
        const unique = shares.filter((s) => {
            const key = `${s.entity_type}:${s.entity_id}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
        for (const s of unique) await this.assertReadable(ctx, s.entity_type, s.entity_id);
        return unique.map((s, i) => ({ entity_type: s.entity_type, entity_id: s.entity_id, shared_by_user_id: ctx.user_id, sort_order: i }));
    }

    private async assertReadable(ctx: OrgContext, type: RecordEntityType, id: string) {
        switch (type) {
            case RecordEntityType.WIKI_PAGE:
                await this.docsAccess.readablePage(ctx, id);
                return;
            case RecordEntityType.WIKI_CHECKLIST: {
                this.need(ctx, 'docs.pages.read');
                const found = await this.prisma.wikiChecklist.count({ where: { id, organization_id: ctx.organization_id } });
                if (!found) throw new NotFoundException({ message: 'Checklist not found', code: 'wiki_checklist_not_found' });
                return;
            }
            case RecordEntityType.CUSTOM_FORM: {
                this.need(ctx, 'docs.forms.read');
                const found = await this.prisma.customForm.count({ where: { id, organization_id: ctx.organization_id } });
                if (!found) throw new NotFoundException({ message: 'Form not found', code: 'form_not_found' });
                return;
            }
            default:
                throw new BadRequestException({ message: 'This kind of record cannot be shared in messages yet', code: 'record_share_type_unsupported' });
        }
    }

    private need(ctx: OrgContext, permission: string) {
        if (!ctx.can(permission)) throw new ForbiddenException({ message: `Sharing this needs ${permission}`, code: 'permission_denied', permissions: [permission] });
    }
}
