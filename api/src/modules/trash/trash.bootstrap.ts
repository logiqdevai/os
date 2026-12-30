import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ActivityUndoRegistry } from '@/shared/activity-undo/activity-undo.registry';
import { TrashService } from '@/shared/trash/trash.service';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { TRASH_APPS } from '@/shared/trash/trash.constants';
import { UpdateAppTrashSettingsSchema, UpdateTrashDefaultSchema } from '@/shared/trash/dto/trash.dto';

const uuid = z.string().uuid();

/**
 * Registers, once every feature module has registered its trash types (onModuleInit):
 * - per app: MCP tools `<prefix>_trash_list | _restore | _purge | _empty | _retention_update`;
 * - organization: `organizations_trash_retention_get | _update`;
 * - per type: an activity-feed Undo on `<prefix>.trashed` that restores the record.
 */
@Injectable()
export class TrashBootstrap implements OnApplicationBootstrap {
    constructor(
        private readonly mcp: McpRegistry,
        private readonly undo: ActivityUndoRegistry,
        private readonly registry: TrashRegistry,
        private readonly trash: TrashService,
        private readonly prisma: PrismaService,
    ) { }

    onApplicationBootstrap() {
        for (const app of TRASH_APPS) {
            const types = this.registry.forModule(app.module);
            if (!types.length) continue;
            const typeEnum = z.enum(types.map((t) => t.type) as [string, ...string[]]);
            const names = types.map((t) => `${t.type} (${t.plural.toLowerCase()})`).join(', ');
            const open = { module: app.module, resource_type: 'trash', any_permissions: app.delete_permissions } as const;
            this.mcp.registerMany([
                {
                    ...open, permission: app.manage_permission, name: `${app.mcp_prefix}_trash_list`, read_only: true,
                    description: `List records in the ${app.label} trash, newest first, with when each is deleted for good (purge_at). Types: ${names}. Members see the types they can delete; ${app.manage_permission} sees all.`,
                    input: z.object({ type: typeEnum.optional(), search: z.string().max(200).optional(), page: z.number().int().min(1).optional(), limit: z.number().int().min(1).max(100).optional() }),
                    handler: (ctx, a) => this.trash.list(ctx, { module: app.module, type: a.type, search: a.search, page: a.page ?? 1, limit: a.limit ?? 25 }),
                },
                {
                    ...open, permission: app.manage_permission, name: `${app.mcp_prefix}_trash_restore`, read_only: false,
                    description: `Restore a record from the ${app.label} trash.`,
                    input: z.object({ type: typeEnum, id: uuid }),
                    handler: (ctx, a) => this.trash.restore(ctx, a.type, a.id),
                },
                {
                    module: app.module, resource_type: 'trash', permission: app.manage_permission, name: `${app.mcp_prefix}_trash_purge`, sensitive: true, read_only: false,
                    description: `Delete a record in the ${app.label} trash permanently. Cannot be undone. Refused during a legal hold.`,
                    input: z.object({ type: typeEnum, id: uuid }),
                    handler: (ctx, a) => this.trash.purge(ctx, a.type, a.id),
                },
                {
                    module: app.module, resource_type: 'trash', permission: app.manage_permission, name: `${app.mcp_prefix}_trash_empty`, sensitive: true, read_only: false,
                    description: `Delete everything in the ${app.label} trash permanently (optionally one type). Cannot be undone. Refused during a legal hold.`,
                    input: z.object({ type: typeEnum.optional() }),
                    handler: (ctx, a) => this.trash.empty(ctx, app.module, a.type),
                },
                {
                    module: app.module, resource_type: 'trash_retention', permission: app.manage_permission, name: `${app.mcp_prefix}_trash_retention_update`, sensitive: true, read_only: false,
                    description: `Set how long the ${app.label} trash keeps records: inherit=true uses the organization default; otherwise retention_days (null = until someone empties the trash).`,
                    input: UpdateAppTrashSettingsSchema,
                    handler: (ctx, a) => this.trash.updateApp(ctx, app.module, a),
                },
            ]);
            for (const t of types.filter((t) => !t.custom)) this.registerUndo(t.type, t.event_prefix, t.permissions[0]);
        }
        const admin = { module: ModuleKey.ADMINISTRATION, resource_type: 'trash_retention', permission: 'organizations.retention.manage' } as const;
        this.mcp.registerMany([
            { ...admin, name: 'organizations_trash_retention_get', read_only: true, description: 'Trash periods: the organization default (days a trashed record stays restorable) and what every app uses.', input: z.object({}), handler: (ctx) => this.trash.settings(ctx) },
            { ...admin, name: 'organizations_trash_retention_update', sensitive: true, read_only: false, description: 'Set the organization default trash period in days (null = keep until someone empties the trash). Apps that inherit follow it.', input: UpdateTrashDefaultSchema, handler: (ctx, a) => this.trash.updateDefault(ctx, a) },
        ]);
    }

    /** Activity feed → Undo on "moved … to the trash": restores the record while it is still in the trash. */
    private registerUndo(typeKey: string, prefix: string, permission: string) {
        const type = this.registry.get(typeKey)!;
        this.undo.register({
            event_key: `${prefix}.trashed`,
            label: 'Restore',
            permission,
            superseded_by: [`${prefix}.trashed`, `${prefix}.restored_from_trash`, `${prefix}.deleted`],
            applicable: async (ctx, events) => {
                const ids = [...new Set(events.map((e) => e.entity_id).filter(Boolean) as string[])];
                const rows: { id: string }[] = await type.delegate(this.prisma).findMany({ where: { id: { in: ids }, ...this.trash.orgWhere(type, ctx.organization_id), deleted_at: { not: null } }, select: { id: true } });
                const live = new Set(rows.map((r) => r.id));
                return new Set(events.filter((e) => e.entity_id && live.has(e.entity_id)).map((e) => e.id));
            },
            undo: (ctx, event) => this.trash.restore(ctx, typeKey, event.entity_id!),
        });
    }
}
