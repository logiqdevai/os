import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { TagsService } from './tags.service';
import { CreateTagSchema, MergeTagSchema, SetTaggingsSchema, TagQuerySchema, UpdateTagSchema } from './dto/tag.dto';

/**
 * Every member may list tags and tag records (REST `@RequireOrgMember`; the record's own update key is checked by the
 * service). MCP needs a key: the self-service key every role template holds.
 */
const MEMBER = 'platform.help.read';
const MANAGE = 'platform.tags.manage';

/** MCP tools for the organization tag vocabulary and record tags (same service as REST). */
@Injectable()
export class TagsMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly tags: TagsService) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'tag' };
        this.registry.registerMany([
            {
                ...base, name: 'platform_tags_list', permission: MEMBER,
                description: 'Tags of the organization (id, name, color, entity types), optionally only those usable on entity_type and matching search.',
                input: TagQuerySchema,
                handler: (ctx, args) => this.tags.findAll(ctx, args),
            },
            {
                ...base, name: 'platform_taggings_set', permission: MEMBER,
                description: 'Set the complete list of tags of a record (entity_type CRM_COMPANY | CRM_CONTACT | CRM_LEAD | CRM_DEAL | PROJECT, entity_id, tag_ids). Tags not listed are removed; to add one, send the current tag ids plus the new one. Needs the update key of the record.',
                input: SetTaggingsSchema,
                handler: (ctx, args) => this.tags.setTaggings(ctx, args),
            },
            {
                ...base, name: 'platform_tags_create', permission: MANAGE,
                description: 'Create a tag (name unique by slug; color neutral | info | success | warning | danger | violet; optional entity_types it applies to).',
                input: CreateTagSchema,
                handler: (ctx, args) => this.tags.create(ctx, args),
            },
            {
                ...base, name: 'platform_tags_update', permission: MANAGE,
                description: 'Rename a tag or change its color or entity types; records keep the tag.',
                input: UpdateTagSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.tags.update(ctx, id, dto),
            },
            {
                ...base, name: 'platform_tags_merge', permission: MANAGE, sensitive: true,
                description: 'Merge a tag into into_id: every record with this tag gets into_id, then this tag is deleted.',
                input: MergeTagSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, args) => this.tags.merge(ctx, args.id, args.into_id),
            },
            {
                ...base, name: 'platform_tags_delete', permission: MANAGE, sensitive: true,
                description: 'Permanently delete a tag and remove it from every record. Cannot be undone.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.tags.remove(ctx, args.id),
            },
        ]);
    }
}
