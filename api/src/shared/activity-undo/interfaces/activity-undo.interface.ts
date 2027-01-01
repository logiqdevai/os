import { RecordEntityType } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** The activity feed row an undo works from (ActivityEvent columns the handlers need). */
export interface UndoableActivity {
    id: string;
    event_key: string;
    entity_type: RecordEntityType | null;
    entity_id: string | null;
    data: unknown;
    occurred_at: Date;
}

/**
 * How to reverse one kind of activity event through the owning module's own service (never a direct table write).
 * Only register events whose inverse is clearly safe: archive → restore, a stage move with the previous stage stored, …
 * Hard deletes, sends, payments, signatures and anything with side effects outside the record are never undoable.
 */
export interface ActivityUndoHandler {
    /** Activity event key this handler reverses, e.g. `crm.company.archived`. */
    event_key: string;
    /** Button label in the feed, e.g. "Restore". */
    label: string;
    /** Permission of the inverse action (the same key the module's own endpoint requires). */
    permission: string;
    /**
     * Later events on the same record that replace the state this event left (for an archive: archived / restored).
     * When one exists, this row is no longer the latest word on the record and is not offered for undo.
     */
    superseded_by: string[];
    /** Of the given rows (same event_key), the ids whose record is still in the state the event left it in. */
    applicable(ctx: OrgContext, events: UndoableActivity[]): Promise<Set<string>>;
    /** Reverse the event through the module's service (it checks access, records its own audit event and activity). */
    undo(ctx: OrgContext, event: UndoableActivity): Promise<unknown>;
}
