import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { ModuleKey, ProposalEventType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ProjectsService } from '@/modules/projects/services/projects.service';
import { ProposalsService } from './proposals.service';
import { CreateProjectFromProposalDto } from './dto/proposal-project.dto';
import { ProposalProjectResult } from './interfaces/proposal-project.interface';
import { num } from './utils/proposal.utils';

/**
 * 03 → 05: a delivery project from a proposal, in any status (won or not, e.g. to start work before signature).
 * The project is created by the projects module (ProjectsService.create: status, members, template, deal link, audit,
 * events); this adds the proposal parts: name, customer, deal, budget from the relevant version, the link both ways.
 */
@Injectable()
export class ProposalProjectService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly proposals: ProposalsService,
        private readonly projects: ProjectsService,
    ) { }

    async createProject(ctx: OrgContext, proposalId: string, dto: CreateProjectFromProposalDto): Promise<ProposalProjectResult> {
        if (!ctx.can('projects.projects.create')) throw new ForbiddenException({ message: 'Creating the project needs projects.projects.create', code: 'permission_denied', permissions: ['projects.projects.create'] });
        const proposal = await this.proposals.getRecord(ctx, proposalId, 'proposals.proposals.convert');
        if (proposal.project_id) {
            const existing = await this.prisma.project.findFirst({ where: { id: proposal.project_id, organization_id: ctx.organization_id, deleted_at: null }, select: { id: true, name: true } });
            if (existing) throw new ConflictException({ message: `This proposal already has the project ${existing.name}`, code: 'proposal_has_project', project_id: existing.id });
        }
        // The version the work is based on: accepted, else the one the customer has, else the working version.
        const versionId = proposal.accepted_version_id ?? proposal.sent_version_id ?? proposal.current_version_id;
        const [version, deal] = await Promise.all([
            versionId ? this.prisma.proposalVersion.findUnique({ where: { id: versionId }, select: { id: true, version_number: true, net_total: true } }) : null,
            proposal.deal_id && ctx.can('crm.deals.read')
                ? this.prisma.crmDeal.findFirst({ where: { id: proposal.deal_id, organization_id: ctx.organization_id, project_id: null, archived_at: null }, select: { id: true } })
                : null,
        ]);
        const budget = version && ctx.can('projects.projects.manage_budgets') ? { budget_amount: num(version.net_total), currency: proposal.currency } : {};

        const project = await this.projects.create(
            ctx,
            {
                name: dto.name ?? proposal.title,
                description: `Created from proposal ${proposal.number} ${proposal.title}${version ? ` (v${version.version_number})` : ''}.`,
                company_id: proposal.company_id ?? undefined,
                owner_membership_id: proposal.owner_membership_id ?? undefined,
                branch_id: proposal.branch_id ?? undefined,
                deal_id: deal?.id,
                template_id: dto.template_id,
                planned_start: dto.planned_start,
                ...budget,
            },
            { proposal_id: proposal.id, proposal_version_id: version?.id ?? null },
        );

        const linked = await this.prisma.$transaction(async (tx) => {
            // Point the proposal at its project unless another request linked one meanwhile.
            const res = await tx.proposal.updateMany({ where: { id: proposalId, organization_id: ctx.organization_id, project_id: proposal.project_id }, data: { project_id: project.id } });
            await tx.proposalEvent.create({ data: { proposal_id: proposalId, version_id: version?.id ?? null, type: ProposalEventType.CONVERTED, actor_user_id: ctx.user_id, metadata: { project_id: project.id, project_name: project.name } } });
            await this.audit.record(ctx, 'proposal.project_created', { resource_type: 'proposal', resource_id: proposalId, branch_id: proposal.branch_id, metadata: { project_id: project.id, version_id: version?.id ?? null, status: proposal.status } }, tx);
            return res.count > 0;
        });
        this.events.publish(ctx, {
            event_key: 'proposals.proposal.project_created', module: ModuleKey.PROPOSALS, entity_kind: 'proposal', entity_id: proposalId,
            payload: { number: proposal.number, title: proposal.title, project_id: project.id, status: proposal.status, owner_membership_id: proposal.owner_membership_id, notify: false },
            activity: { summary: `created project ${project.name} from proposal ${proposal.number}`, entity_label: proposal.title, company_id: proposal.company_id, project_id: project.id },
        });
        return { project_id: project.id, project_name: project.name, linked_to_proposal: linked };
    }
}
