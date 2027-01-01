import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { SavedViewsService } from './saved-views.service';
import { SavedViewQuerySchema } from './dto/saved-views-query.schema';
import { CreateSavedViewSchema, UpdateSavedViewSchema } from './dto/saved-views.dto';

/**
 * Every member may keep saved views (REST `@RequireOrgMember`; shared views need `platform.saved_views.manage_shared`,
 * checked by the service). MCP needs a key: the self-service key every role template holds.
 */
const MEMBER = 'platform.help.read';

/** MCP tools for saved list views (same service as REST). */
@Injectable()
export class SavedViewsMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly views: SavedViewsService) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'saved_view', permission: MEMBER };
        this.registry.registerMany([
            {
                ...base, name: 'platform_saved_views_list',
                description: 'Saved views I can use for one entity_type (e.g. CRM_DEAL): my personal views, team views and organization views, with filters, sorting, layout and can_edit.',
                input: SavedViewQuerySchema,
                handler: (ctx, args) => this.views.findAll(ctx, args),
            },
            {
                ...base, name: 'platform_saved_views_create',
                description: 'Save a list view: entity_type, name, layout, filters (keys like the list tool arguments), sorting, columns, search, is_default. visibility TEAM or ORGANIZATION needs platform.saved_views.manage_shared.',
                input: CreateSavedViewSchema,
                handler: (ctx, args) => this.views.create(ctx, args),
            },
            {
                ...base, name: 'platform_saved_views_update',
                description: 'Update a saved view by id (own personal views; shared views need platform.saved_views.manage_shared).',
                input: UpdateSavedViewSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.views.update(ctx, id, dto),
            },
            {
                ...base, name: 'platform_saved_views_delete', sensitive: true,
                description: 'Permanently delete a saved view (same edit rules as platform_saved_views_update).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.views.remove(ctx, args.id),
            },
        ]);
    }
}
