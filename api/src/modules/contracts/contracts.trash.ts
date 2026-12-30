import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ContractStatus, ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { CONTRACT_READ, contractScopeWhere } from './shared/contracts.utils';

/**
 * Contracts in the Contracts trash (shared/trash). Only drafts that were never sent for signature can go to the trash
 * (anything else is a legal record: archive it). The daily clean-up (or "Delete forever") removes the contract with its
 * versions, sections, parties, project links and obligations (FK cascade), tags, custom field values and links.
 * Obligations deleted on their own go to the same trash.
 */
@Injectable()
export class ContractsTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'contract_obligation', module: ModuleKey.CONTRACTS, event_prefix: 'contracts.obligation', label: 'Obligation', plural: 'Obligations',
            permissions: ['contracts.obligations.manage'],
            delegate: (db) => db.contractObligation,
            org_where: (org) => ({ contract: { organization_id: org } }),
            select: { title: true, contract_id: true, contract: { select: { number: true, title: true, deleted_at: true } } },
            display: (r) => ({ title: r.title, subtitle: r.contract ? `${r.contract.number} · ${r.contract.title}` : null }),
            search: ['title', 'description'],
            // Same rule as the delete endpoint: obligations of contracts the caller can see.
            scope: (ctx) => ({ contract: contractScopeWhere(ctx, CONTRACT_READ) }),
            assertRestorable: (_ctx, row) => {
                if (row.contract?.deleted_at) throw new ConflictException({ message: 'Restore the contract first', code: 'parent_in_trash' });
            },
            route: () => '/contracts/obligations',
            purge: async (_ctx, row, db) => { await db.contractObligation.delete({ where: { id: row.id } }); },
        });
        this.registry.register({
            type: 'contract', module: ModuleKey.CONTRACTS, entity_type: RecordEntityType.CONTRACT, event_prefix: 'contracts.contract', label: 'Contract', plural: 'Contracts',
            permissions: ['contracts.contracts.delete'],
            delegate: (db) => db.contract,
            select: { number: true, title: true, status: true },
            display: (r) => ({ title: r.title, subtitle: r.number }),
            search: ['title', 'number'],
            scope: (ctx) => contractScopeWhere(ctx, 'contracts.contracts.delete') as Record<string, unknown>,
            route: (id) => `/contracts/${id}`,
            assertTrashable: async (_ctx, row) => {
                const requests = await this.prisma.signatureRequest.count({ where: { contract_id: row.id } });
                if (row.status !== ContractStatus.DRAFT || requests) throw new ConflictException({ message: 'Only drafts that were never sent for signature can be deleted. Archive it instead.', code: 'contract_not_deletable' });
            },
            purge: async (_ctx, row, db) => {
                // The version pointers reference the versions the delete cascades to: clear them first.
                await db.contract.update({ where: { id: row.id }, data: { current_version_id: null, signed_version_id: null } });
                await db.contract.delete({ where: { id: row.id } });
            },
        });
    }
}
