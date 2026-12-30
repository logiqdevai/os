import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { DocsAccessService } from '@/modules/docs/docs-access.service';
import { DocsPollsService } from '@/modules/docs/services/polls.service';
import { ProjectsService } from '@/modules/projects/services/projects.service';
import { TasksService } from '@/modules/tasks/services/tasks.service';
import { CrmCompaniesService } from '@/modules/crm/companies/companies.service';
import { CrmContactsService } from '@/modules/crm/contacts/contacts.service';
import { CrmDealsService } from '@/modules/crm/deals/deals.service';
import { TicketsService } from '@/modules/support/tickets/tickets.service';
import { InvoicesService } from '@/modules/billing/services/invoices.service';
import { ProposalsService } from '@/modules/proposals/proposals.service';
import { ContractsService } from '@/modules/contracts/contracts/contracts.service';
import type { RecordShareInputDto } from '../dto/message.dto';

/**
 * 12 §24 — business records shared into messages. Only the reference is stored: every reader's browser loads the record
 * through the normal API with their own permissions, so a share never reveals a record to someone who cannot open it.
 * The sender must be able to read what they share: each type is checked with its module's read permission and the
 * module's own single read (`findOne`), which applies that module's scope (own / team / customer / project).
 */
@Injectable()
export class MessageRecordSharesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly docsAccess: DocsAccessService,
        private readonly polls: DocsPollsService,
        private readonly projects: ProjectsService,
        private readonly tasks: TasksService,
        private readonly companies: CrmCompaniesService,
        private readonly contacts: CrmContactsService,
        private readonly deals: CrmDealsService,
        private readonly tickets: TicketsService,
        private readonly invoices: InvoicesService,
        private readonly proposals: ProposalsService,
        private readonly contracts: ContractsService,
    ) { }

    /** Read permission and the owning module's scoped single read, per shareable type outside Docs. */
    private readonly readers: Partial<Record<RecordEntityType, { permission: string; read: (ctx: OrgContext, id: string) => Promise<unknown> }>> = {
        PROJECT: { permission: 'projects.projects.read', read: (ctx, id) => this.projects.findOne(ctx, id) },
        TASK: { permission: 'tasks.tasks.read', read: (ctx, id) => this.tasks.findOne(ctx, id) },
        CRM_COMPANY: { permission: 'crm.companies.read', read: (ctx, id) => this.companies.findOne(ctx, id) },
        CRM_CONTACT: { permission: 'crm.contacts.read', read: (ctx, id) => this.contacts.findOne(ctx, id) },
        CRM_DEAL: { permission: 'crm.deals.read', read: (ctx, id) => this.deals.findOne(ctx, id) },
        TICKET: { permission: 'support.tickets.read', read: (ctx, id) => this.tickets.findOne(ctx, id) },
        INVOICE: { permission: 'finance.invoices.read', read: (ctx, id) => this.invoices.findOne(ctx, id) },
        PROPOSAL: { permission: 'proposals.proposals.read', read: (ctx, id) => this.proposals.findOne(ctx, id) },
        CONTRACT: { permission: 'contracts.contracts.read', read: (ctx, id) => this.contracts.findOne(ctx, id) },
        WIKI_POLL: { permission: 'docs.polls.read', read: (ctx, id) => this.polls.findOne(ctx, id) },
    };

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
            default: {
                const reader = this.readers[type];
                if (!reader) break;
                this.need(ctx, reader.permission);
                try {
                    await reader.read(ctx, id);
                } catch {
                    // Out of scope and missing look the same, so a share never confirms that a record exists.
                    throw new NotFoundException({ message: 'One of the shared records was not found', code: 'record_share_not_found', entity_type: type });
                }
                return;
            }
        }
        throw new BadRequestException({ message: 'This kind of record cannot be shared in messages', code: 'record_share_type_unsupported' });
    }

    private need(ctx: OrgContext, permission: string) {
        if (!ctx.can(permission)) throw new ForbiddenException({ message: `Sharing this needs ${permission}`, code: 'permission_denied', permissions: [permission] });
    }
}
