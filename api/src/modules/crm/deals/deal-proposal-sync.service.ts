import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { CrmDealStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { EventsService, PublishedEvent } from '@/shared/events/events.service';
import { systemContext } from '@/modules/finance-shared/system-context.utils';
import { CrmDealsService } from './deals.service';

const ACCEPTED = 'proposals.proposal.accepted';

/**
 * 02 ↔ 03 — "proposal accepted → Closed Won". Listens on the event bus for `proposals.proposal.accepted` (published by
 * every accept path: the public link, the customer portal and any member or MCP action) and moves the linked deal to
 * its pipeline's won stage through `CrmDealsService.markWon`, so stage history, won date, customer lifecycle, the
 * `crm.deal.won` audit row and event all follow the normal rules. Deals that are already won or lost are left alone.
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
        let deal = await this.prisma.crmDeal.findFirst({ where: { id: dealId, organization_id: event.organization_id }, select: { id: true, status: true, won_note: true, merged_into_id: true } });
        // A merged deal lives on in the surviving record.
        if (deal?.merged_into_id) deal = await this.prisma.crmDeal.findFirst({ where: { id: deal.merged_into_id, organization_id: event.organization_id }, select: { id: true, status: true, won_note: true, merged_into_id: true } });
        if (!deal || deal.status !== CrmDealStatus.OPEN) return;
        const number = typeof p.number === 'string' ? p.number : null;
        await this.deals.markWon(systemContext(event.organization_id), deal.id, {
            ...(!deal.won_note && { won_note: number ? `Proposal ${number} accepted` : 'Proposal accepted' }),
        });
    }
}
