import { Prisma, TimeEntrySource } from 'generated/prisma';
import type { INVOICEABLE_SELECT } from '../time-entries.constants';

/** Where an entry came from when it was not typed in by hand (internal callers only). */
export interface EntryOrigin {
    source: TimeEntrySource;
    calendar_event_id?: string | null;
    import_job_id?: string | null;
    external_ref?: string | null;
    /** Runs inside the entry's transaction once the row exists; throwing rolls the entry back (accepting a suggestion claims it here). */
    within_transaction?: (tx: Prisma.TransactionClient, entryId: string) => Promise<unknown>;
}

export type InvoiceableTimeEntry = Prisma.TimeEntryGetPayload<{ select: typeof INVOICEABLE_SELECT }>;
