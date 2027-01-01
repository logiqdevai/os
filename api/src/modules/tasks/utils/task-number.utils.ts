import { NumberResetPolicy, Prisma } from 'generated/prisma';
import { isUniqueViolation } from '@/core/databases/prisma/prisma-errors.utils';

const ENTITY = 'task';
const PREFIX = 'TASK';

/**
 * Allocate the next task number (06 §3) for a team inside the caller's transaction. Each team has its own counter
 * (NumberSequence entity_type `task`, prefix = team id; tasks without a team share prefix `TASK`), so every team
 * starts at 1 like Linear (WEB-1, APP-1). The atomic `increment` takes a row lock until the transaction commits, so two
 * concurrent creates never get the same number. Unique key: Task @@unique([organization_id, team_id, number]).
 */
export async function nextTaskNumber(tx: Prisma.TransactionClient, organizationId: string, teamId: string | null): Promise<number> {
    const prefix = teamId ?? PREFIX;
    let seq = await tx.numberSequence.findFirst({ where: { organization_id: organizationId, entity_type: ENTITY, prefix, year: null } });
    if (!seq) {
        // Trashed tasks keep their number (and the unique key), so they count too.
        const max = await tx.task.aggregate({ where: { organization_id: organizationId, team_id: teamId, deleted_at: undefined }, _max: { number: true } });
        try {
            seq = await tx.numberSequence.create({
                data: { organization_id: organizationId, entity_type: ENTITY, prefix, year: null, reset_policy: NumberResetPolicy.NEVER, padding: 0, next_number: (max._max.number ?? 0) + 1 },
            });
        } catch (error) {
            if (!isUniqueViolation(error)) throw error;
            seq = await tx.numberSequence.findFirstOrThrow({ where: { organization_id: organizationId, entity_type: ENTITY, prefix, year: null } });
        }
    }
    const updated = await tx.numberSequence.update({ where: { id: seq.id }, data: { next_number: { increment: 1 } } });
    return updated.next_number - 1;
}

/** Fallback key for tasks without a team (or a team without a task key). */
export const DEFAULT_TASK_KEY = 'TASK';

export const taskIdentifier = (task: { number: number; team?: { task_key: string | null } | null }) => `${task.team?.task_key || DEFAULT_TASK_KEY}-${task.number}`;

/** Parse `WEB-142` → { key: 'WEB', number: 142 }. */
export function parseTaskIdentifier(value: string): { key: string; number: number } | null {
    const m = /^([A-Za-z][A-Za-z0-9]{0,9})-(\d{1,9})$/.exec(value.trim());
    return m ? { key: m[1].toUpperCase(), number: Number(m[2]) } : null;
}

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * Lexicographic rank strictly between `a` and `b` (null = open end) for manual ordering on boards (fractional
 * indexing). Ranks never end in '0', so there is always room between two neighbours.
 */
export function rankBetween(a: string | null | undefined, b: string | null | undefined): string {
    const lo = a ?? '';
    let hi: string | null = b ?? null;
    if (hi !== null && lo >= hi) hi = null;
    let result = '';
    for (let i = 0; i < 64; i++) {
        const loDigit = i < lo.length ? DIGITS.indexOf(lo[i]) : 0;
        const hiDigit = hi !== null && i < hi.length ? DIGITS.indexOf(hi[i]) : DIGITS.length;
        if (hiDigit - loDigit > 1) return result + DIGITS[Math.floor((loDigit + hiDigit) / 2)];
        result += DIGITS[loDigit];
        if (hiDigit - loDigit === 1) hi = null;
    }
    return result + 'i';
}
