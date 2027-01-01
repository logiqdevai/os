import { Injectable } from '@nestjs/common';
import { NumberResetPolicy, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AllocateNumberOptions } from './interfaces/numbering.interface';
import { isUniqueViolation } from '@/core/databases/prisma/prisma-errors.utils';

/** Default prefixes per document type (organizations may add their own NumberSequence rows). */
const NUMBER_PREFIXES = {
    proposal: 'PRO',
    contract: 'CTR',
    invoice: 'INV',
    credit_note: 'CN',
    ticket: 'TCK',
} as const;

type NumberedEntity = keyof typeof NUMBER_PREFIXES | (string & {});

/**
 * Platform document numbering (NumberSequence) shared by 03 Proposals, 04 Contracts and 08 Billing.
 * `next()` must run inside the caller's transaction so a rolled-back create never burns a number twice;
 * the counter row is locked with an atomic increment, numbers are never reused.
 *
 * Format: `format` column when set (tokens {PREFIX} {YYYY} {YY} {####…} {N}), otherwise PREFIX-YYYY-0001
 * (or PREFIX-0001 when the sequence never resets).
 */
@Injectable()
export class NumberingService {
    constructor(private readonly prisma: PrismaService) { }

    async next(tx: Prisma.TransactionClient | null, organizationId: string, entityType: NumberedEntity, options: AllocateNumberOptions = {}): Promise<string> {
        const client = tx ?? this.prisma;
        const prefix = options.prefix ?? NUMBER_PREFIXES[entityType as keyof typeof NUMBER_PREFIXES] ?? entityType.slice(0, 3).toUpperCase();
        const resetPolicy = options.reset_policy ?? NumberResetPolicy.YEARLY;
        const year = resetPolicy === NumberResetPolicy.YEARLY ? (options.date ?? new Date()).getUTCFullYear() : null;

        // Prisma's compound unique cannot match a NULL year, so find-or-create explicitly, then increment atomically.
        let seq = await client.numberSequence.findFirst({ where: { organization_id: organizationId, entity_type: entityType, prefix, year } });
        if (!seq) {
            try {
                seq = await client.numberSequence.create({
                    data: { organization_id: organizationId, entity_type: entityType, prefix, year, reset_policy: resetPolicy, padding: options.padding ?? 4 },
                });
            } catch (error) {
                if (!isUniqueViolation(error)) throw error;
                seq = await client.numberSequence.findFirstOrThrow({ where: { organization_id: organizationId, entity_type: entityType, prefix, year } });
            }
        }
        const updated = await client.numberSequence.update({ where: { id: seq.id }, data: { next_number: { increment: 1 } } });
        const n = updated.next_number - 1;
        return this.render(updated.format, prefix, year, n, updated.padding);
    }

    /** Preview the next number without allocating it (forms show "will be PRO-2026-0042"). */
    async peek(organizationId: string, entityType: NumberedEntity, options: AllocateNumberOptions = {}) {
        const prefix = options.prefix ?? NUMBER_PREFIXES[entityType as keyof typeof NUMBER_PREFIXES] ?? entityType.slice(0, 3).toUpperCase();
        const resetPolicy = options.reset_policy ?? NumberResetPolicy.YEARLY;
        const year = resetPolicy === NumberResetPolicy.YEARLY ? (options.date ?? new Date()).getUTCFullYear() : null;
        const seq = await this.prisma.numberSequence.findFirst({ where: { organization_id: organizationId, entity_type: entityType, prefix, year } });
        return this.render(seq?.format ?? null, prefix, year, seq?.next_number ?? 1, seq?.padding ?? options.padding ?? 4);
    }

    /**
     * A number typed by a person (e.g. a renamed proposal). When it fits one of the organization's sequences for this
     * document type at or past its counter, the counter moves past it, so `next()` never hands out a number in use.
     * Numbers in any other format need no bookkeeping. Call inside the caller's transaction.
     */
    async claim(tx: Prisma.TransactionClient | null, organizationId: string, entityType: NumberedEntity, number: string): Promise<void> {
        const client = tx ?? this.prisma;
        const sequences = await client.numberSequence.findMany({ where: { organization_id: organizationId, entity_type: entityType } });
        for (const seq of sequences) {
            // The sequence's format with the counter as a capture group; everything else must match literally.
            const MARK = '\u0001';
            const escaped = this.layout(seq.format, seq.prefix, seq.year, () => MARK).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const match = new RegExp(`^${escaped.split(MARK).join('(\\d+)')}$`).exec(number);
            const n = match?.[1] ? Number(match[1]) : NaN;
            if (Number.isSafeInteger(n) && n >= seq.next_number) {
                await client.numberSequence.updateMany({ where: { id: seq.id, next_number: { lte: n } }, data: { next_number: n + 1 } });
            }
        }
    }

    private render(format: string | null, prefix: string, year: number | null, n: number, padding: number) {
        return this.layout(format, prefix, year, (width) => String(n).padStart(width ?? padding, '0'));
    }

    /** The number's text with `counter(width)` in place of the running number (`width` from a {####} token). */
    private layout(format: string | null, prefix: string, year: number | null, counter: (width?: number) => string) {
        if (!format) return year ? `${prefix}-${year}-${counter()}` : `${prefix}-${counter()}`;
        return format
            .replace(/\{PREFIX\}/g, prefix)
            .replace(/\{YYYY\}/g, year ? String(year) : '')
            .replace(/\{YY\}/g, year ? String(year).slice(-2) : '')
            .replace(/\{#+\}/g, (m) => counter(m.length - 2))
            .replace(/\{N\}/g, () => counter(1))
            .replace(/--+/g, '-');
    }
}
