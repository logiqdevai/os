import { Injectable } from '@nestjs/common';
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

/**
 * Registry of undoable activity events (14 §7 activity feed → Undo). Feature modules register theirs in `onModuleInit`
 * (a `<feature>.activity-undo.ts` provider), exactly like starter data and MCP tools.
 */
@Injectable()
export class ActivityUndoRegistry {
    private readonly handlers = new Map<string, ActivityUndoHandler>();

    register(handler: ActivityUndoHandler) {
        if (this.handlers.has(handler.event_key)) throw new Error(`Activity undo handler ${handler.event_key} registered twice`);
        this.handlers.set(handler.event_key, handler);
    }

    registerMany(handlers: ActivityUndoHandler[]) {
        handlers.forEach((h) => this.register(h));
    }

    get(eventKey: string): ActivityUndoHandler | undefined {
        return this.handlers.get(eventKey);
    }

    keys(): string[] {
        return [...this.handlers.keys()];
    }
}

/** Archive → restore handler: undoable while the record is still archived; the module restores it. */
export function archiveUndoHandler(opts: {
    event_key: string;
    restored_key: string;
    permission: string;
    /** Ids (of `ids`) that are archived right now in this organization. */
    archivedIds: (ctx: OrgContext, ids: string[]) => Promise<string[]>;
    restore: (ctx: OrgContext, id: string) => Promise<unknown>;
    label?: string;
}): ActivityUndoHandler {
    return {
        event_key: opts.event_key,
        label: opts.label ?? 'Restore',
        permission: opts.permission,
        superseded_by: [opts.event_key, opts.restored_key],
        async applicable(ctx, events) {
            const ids = [...new Set(events.map((e) => e.entity_id).filter(Boolean) as string[])];
            const archived = new Set(ids.length ? await opts.archivedIds(ctx, ids) : []);
            return new Set(events.filter((e) => e.entity_id && archived.has(e.entity_id)).map((e) => e.id));
        },
        undo: (ctx, event) => opts.restore(ctx, event.entity_id as string),
    };
}
