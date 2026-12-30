import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ContractStatus, ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { contractScopeWhere } from './shared/contracts.utils';

/**
 * Contracts in the Contracts trash (shared/trash). Only drafts that were never sent for signature can go to the trash
 * (anything else is a legal record: archive it). The daily clean-up (or "Delete forever") removes the contract with its
 * versions, sections, parties, project links and obligations (FK cascade), tags, custom field values and links.
 */
@Injectable()
export class ContractsTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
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
