import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, ProposalPaymentTrigger, ProposalSectionType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { systemContext } from '@/shared/authorization/utils/system-context.utils';
import { ProposalTemplatesService } from './proposal-templates.service';
import { CreateProposalTemplateDto } from './dto/proposal-template.dto';

const S = ProposalSectionType;

/**
 * A professional proposal template every organization starts with (Proposals → Templates): a complete structure
 * with the usual commercial sections, default payment plan and terms, and keywords ({{contact.first_name}} …) that
 * are filled in when the proposal is sent. Teams edit or duplicate it per type of work.
 */
const PROFESSIONAL_TEMPLATE: CreateProposalTemplateDto = {
    name: 'Professional services proposal',
    description: 'Complete proposal for a project: summary, scope, deliverables, timeline, investment, payment plan and terms. Edit it to match your services.',
    work_type: 'project',
    language: 'en',
    default_validity_days: 30,
    change_summary: 'Starter template',
    sections: [
        {
            type: S.COVER, title: 'Cover', is_required: true,
            body_template: '# {{proposal.title}}\n\nProposal {{proposal.number}} for **{{company.name}}**\n\nPrepared for {{contact.name}} by {{proposal.owner}}, {{organization.name}}\n\nValid until {{proposal.valid_until}}',
        },
        {
            type: S.EXECUTIVE_SUMMARY, title: 'Executive summary', is_required: true,
            body_template: 'Dear {{contact.first_name}},\n\nThank you for the opportunity to work with {{company.name}}. This proposal sets out how {{organization.name}} will help you reach your goals: what we will deliver, how we will work together, the timeline and the investment.\n\n**Your goals**\n\n- Goal 1: what success looks like for you\n- Goal 2\n- Goal 3\n\n**Our recommendation**\n\nSummarise the approach in two or three sentences and the main outcome the customer gets.',
        },
        {
            type: S.OVERVIEW, title: 'About us',
            body_template: '{{organization.name}} helps companies like {{company.name}} plan, build and run their digital products. Describe your team, your experience with similar projects and why the customer can rely on you.\n\n- Relevant project or client\n- Relevant project or client\n- Certifications, partnerships or awards',
        },
        {
            type: S.SCOPE, title: 'Scope of work', is_required: true,
            body_template: 'The work covers the following:\n\n1. **Discovery and planning**: workshops, requirements, project plan.\n2. **Design**: wireframes and visual design, reviewed with you.\n3. **Build**: development, content entry and integrations.\n4. **Testing and launch**: quality checks, your acceptance, go-live.\n5. **Handover**: training and documentation.\n\nAnything not listed here is out of scope and can be added through a change request.',
        },
        {
            type: S.DELIVERABLES, title: 'Deliverables',
            body_template: '| Deliverable | Description |\n| --- | --- |\n| Project plan | Milestones, responsibilities and dates |\n| Designs | Approved designs for the agreed pages or screens |\n| Working solution | Built, tested and launched |\n| Documentation | Admin guide and handover notes |',
        },
        {
            type: S.TIMELINE, title: 'Timeline',
            body_template: 'We can start within two weeks of your acceptance. Planned phases:\n\n| Phase | Duration |\n| --- | --- |\n| Discovery and planning | 1–2 weeks |\n| Design | 2–3 weeks |\n| Build | 4–6 weeks |\n| Testing and launch | 1–2 weeks |\n\nThe timeline depends on timely feedback and approvals from {{company.name}}.',
        },
        {
            type: S.PRICING, title: 'Investment', is_required: true,
            body_template: 'The investment for the scope above is shown in the price table. Optional items can be selected on this page before you accept. Prices exclude taxes unless stated otherwise.',
        },
        {
            type: S.PAYMENT_SCHEDULE, title: 'Payment schedule',
            body_template: 'Payments follow the schedule below. Invoices are due within 14 days of the invoice date.',
        },
        {
            type: S.ASSUMPTIONS, title: 'Assumptions',
            body_template: '- {{company.name}} names one contact person who gives feedback within three working days.\n- Content, logins and brand assets are provided before the build phase starts.\n- Up to two rounds of changes are included per design deliverable.',
        },
        {
            type: S.EXCLUSIONS, title: 'Exclusions',
            body_template: '- Third-party licences, hosting and subscription fees, unless listed in the price table.\n- Copywriting, translation and photography.\n- Work after launch beyond the included warranty; a support plan can be agreed separately.',
        },
        {
            type: S.TERMS, title: 'Terms & conditions', is_required: true,
            body_template: '1. **Validity.** This proposal is valid until {{proposal.valid_until}}.\n2. **Changes.** Changes to the scope are agreed in writing and may change the price and the timeline.\n3. **Intellectual property.** Ownership of the deliverables passes to {{company.name}} once all invoices are paid.\n4. **Warranty.** We fix defects reported within 30 days of launch free of charge.\n5. **Confidentiality.** Both parties keep each other\'s confidential information private.\n6. **Cancellation.** Work completed up to cancellation is invoiced.',
        },
        {
            type: S.NEXT_STEPS, title: 'Next steps',
            body_template: '1. Review the proposal and ask any questions in the comments.\n2. Accept the proposal online.\n3. We schedule the kickoff meeting with you.\n\nWe look forward to working with you, {{contact.first_name}}.\n\n{{proposal.owner}}\n{{organization.name}}',
        },
    ],
    defaults: {
        payment_terms: 'Invoices are due within 14 days of the invoice date. Prices exclude taxes unless stated otherwise.',
        payment_schedule: [
            { name: 'Deposit', trigger: ProposalPaymentTrigger.ON_ACCEPTANCE, percentage: 40 },
            { name: 'Design approved', trigger: ProposalPaymentTrigger.ON_MILESTONE, percentage: 40, milestone_name: 'Design approved' },
            { name: 'Launch', trigger: ProposalPaymentTrigger.ON_DELIVERY, percentage: 20 },
        ],
    },
};

/** Module 03 starter data: the professional proposal template (default when the organization has none). */
@Injectable()
export class ProposalsStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly templates: ProposalTemplatesService,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
        this.registry.register({
            key: 'proposals.templates',
            module: ModuleKey.PROPOSALS,
            description: 'Professional services proposal template',
            seed: async ({ organization_id }) => {
                const [existing, hasDefault] = await Promise.all([
                    this.prisma.proposalTemplate.count({ where: { organization_id, name: PROFESSIONAL_TEMPLATE.name } }),
                    this.prisma.proposalTemplate.count({ where: { organization_id, is_default: true, archived_at: null } }),
                ]);
                if (existing) return;
                await this.templates.create(systemContext(organization_id), { ...PROFESSIONAL_TEMPLATE, is_default: !hasDefault });
            },
        });
    }
}
