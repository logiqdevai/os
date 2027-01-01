import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { CrmDealStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { EventsService } from '@/shared/events/events.service';
import { systemContext } from '@/shared/authorization/utils/system-context.utils';
import { CrmDealsService } from './deals.service';
import { PublishedEvent } from '@/shared/events/interfaces/events.interface';

const ACCEPTED = 'proposals.proposal.accepted';

/**
 * 02 ↔ 03 — "proposal accepted → Closed Won". Listens on the event bus for `proposals.proposal.accepted` (published by
 * every accept path: the public link, the customer portal and any member or MCP action) and moves the linked deal to
 * its pipeline's won stage through `CrmDealsService.markWon`, so stage history, won date, customer lifecycle, the
 * `crm.deal.won` audit row and event all follow the normal rules. Deals that are already won or lost are left alone.
 * Each pipeline can switch this off (`win_on_proposal_accept`) or keep the company a prospect (`customer_on_proposal_accept`).
 * The deal owner and assignees get a "won by proposal acceptance" notification instead of the generic one.
 * Runs as the platform (actor SYSTEM, channel automation): the customer who accepted holds no CRM permissions.
 */
@Injectable()
export class CrmDealProposalSync implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(CrmDealProposalSync.name);
    private readonly listener = (event: PublishedEvent) => {
        if (event.event_key !== ACCEPTED) return;
        this.onAccepted(event).catch((error) => this.logger.warn(`deal sync for proposal ${event.entity_id} failed: ${(error as Error).message}`));
    };

    constructor(
        private readonly prisma: PrismaService,
        private readonly events: EventsService,
        private readonly deals: CrmDealsService,
    ) { }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    private async onAccepted(event: PublishedEvent) {
        const p = (event.payload ?? {}) as Record<string, unknown>;
        const dealId = typeof p.deal_id === 'string' && p.deal_id ? p.deal_id : null;
        if (!dealId) return;
        const select = {
            id: true, name: true, status: true, won_note: true, merged_into_id: true,
            company: { select: { name: true } },
            pipeline: { select: { win_on_proposal_accept: true, customer_on_proposal_accept: true } },
        } as const;
        let deal = await this.prisma.crmDeal.findFirst({ where: { id: dealId, organization_id: event.organization_id }, select });
        // A merged deal lives on in the surviving record.
        if (deal?.merged_into_id) deal = await this.prisma.crmDeal.findFirst({ where: { id: deal.merged_into_id, organization_id: event.organization_id }, select });
        if (!deal || deal.status !== CrmDealStatus.OPEN || !deal.pipeline.win_on_proposal_accept) return;
        const number = typeof p.number === 'string' ? p.number : null;
        const setCustomer = deal.pipeline.customer_on_proposal_accept;
        const proposal = number ? `Proposal ${number}` : 'The proposal';
        const body = `${proposal} was accepted by the customer, so the deal was marked won${setCustomer && deal.company ? ` and ${deal.company.name} is now a customer` : ''}.`;
        await this.deals.markWon(systemContext(event.organization_id), deal.id, {
            ...(!deal.won_note && { won_note: number ? `Proposal ${number} accepted` : 'Proposal accepted' }),
            set_customer: setCustomer,
        }, { title: `Deal won: ${deal.name}`, body });
    }
}
