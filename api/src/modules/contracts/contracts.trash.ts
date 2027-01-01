import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ContractStatus, ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { CONTRACT_READ, contractScopeWhere } from './shared/contracts.utils';
import { isoDate } from '@/shared/utils/dates/date.utils';

const CLOSED: ContractStatus[] = [ContractStatus.TERMINATED, ContractStatus.EXPIRED, ContractStatus.CANCELLED];
const DAY = 86_400_000;

/**
 * Contracts in the Contracts trash (shared/trash). Drafts that were never sent for signature can always go to the trash.
 * Anything else is a legal record (04 §84): only once it is closed (terminated, expired or cancelled), its contract
 * type's `retention_days` have passed since `closed_at`, and no other contract in its lineage points to it. Without a
 * retention period on the type, it is kept indefinitely (archive it instead). The daily clean-up (or "Delete forever") removes the contract with its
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
                if (row.status === ContractStatus.DRAFT && !requests) return;
                await this.assertRetentionEnded(row.id);
            },
            purge: async (_ctx, row, db) => {
                // The version pointers reference the versions the delete cascades to: clear them first.
                await db.contract.update({ where: { id: row.id }, data: { current_version_id: null, signed_version_id: null } });
                await db.contract.delete({ where: { id: row.id } });
            },
        });
    }

    /** 04 §84 — a signed or sent contract may only be deleted after its retention period, without breaking lineage. */
    private async assertRetentionEnded(id: string) {
        const c = await this.prisma.contract.findUniqueOrThrow({
            where: { id },
            select: { status: true, closed_at: true, type: { select: { retention_days: true } }, _count: { select: { children: { where: { deleted_at: null } } } }, supersedes: { select: { id: true } } },
        });
        const retention = c.type?.retention_days;
        if (!CLOSED.includes(c.status) || !c.closed_at || retention === null || retention === undefined) {
            throw new ConflictException({ message: 'Signed or sent contracts are legal records and are kept. Archive it instead. A closed contract can be deleted once the retention period of its contract type has passed.', code: 'contract_not_deletable' });
        }
        const until = new Date(c.closed_at.getTime() + retention * DAY);
        if (until.getTime() > Date.now()) {
            throw new ConflictException({ message: `This contract must be kept until ${isoDate(until)} (retention period of its contract type).`, code: 'contract_retained', retained_until: until.toISOString() });
        }
        if (c._count.children || c.supersedes) {
            throw new ConflictException({ message: 'Other contracts (amendments, renewals or a superseded agreement) refer to this one. Delete or archive them first, or archive this contract.', code: 'contract_in_lineage' });
        }
    }
}
