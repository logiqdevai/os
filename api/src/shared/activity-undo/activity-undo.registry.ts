import { Injectable } from '@nestjs/common';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ActivityUndoHandler } from './interfaces/activity-undo.interface';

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
