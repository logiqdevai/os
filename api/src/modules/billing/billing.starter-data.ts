import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, Prisma, TaxBehavior } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { dec } from '@/modules/finance-shared/money.utils';
import { EUROPEAN_VAT_RATES } from './constants/vat-rates.constants';

const REVERSE_CHARGE_NOTE = 'Reverse charge: VAT to be accounted for by the recipient (Article 196, Council Directive 2006/112/EC).';

/** Module 08 starter data: the VAT rates of the organization's country (European countries for now). */
@Injectable()
export class BillingStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'billing.tax_rates',
                module: ModuleKey.FINANCE,
                description: 'VAT rates of the organization country',
                seed: async ({ organization_id, country }) => {
                    // Waits until the organization sets its country (sign-up or Organization profile).
                    if (!country) return 'deferred';
                    const vat = EUROPEAN_VAT_RATES[country];
                    if (!vat) return 'applied';
                    const existing = await this.prisma.taxRate.findMany({ where: { organization_id }, select: { percentage: true, is_reverse_charge: true, is_default: true } });
                    const has = (pct: number, reverse: boolean) => existing.some((r) => Number(r.percentage) === pct && r.is_reverse_charge === reverse);
                    const rows: Prisma.TaxRateCreateManyInput[] = [];
                    const base = { organization_id, country, behavior: TaxBehavior.EXCLUSIVE };
                    if (!has(vat.standard, false)) rows.push({ ...base, name: `VAT ${vat.standard}%`, percentage: dec(vat.standard), tax_category: 'standard', is_default: !existing.some((r) => r.is_default) });
                    for (const pct of vat.reduced.filter((p) => !has(p, false))) rows.push({ ...base, name: `VAT ${pct}% (reduced)`, percentage: dec(pct), tax_category: 'reduced' });
                    if (vat.eu && !has(0, true)) rows.push({ ...base, name: 'Reverse charge 0%', percentage: dec(0), tax_category: 'reverse_charge', is_reverse_charge: true, invoice_note: REVERSE_CHARGE_NOTE });
                    if (rows.length) await this.prisma.taxRate.createMany({ data: rows });
                },
            },
        ]);
    }
}
