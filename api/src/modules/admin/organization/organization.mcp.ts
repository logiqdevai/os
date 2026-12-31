import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { OrganizationService } from './organization.service';
import { UpdateOrganizationSchema } from './dto/organization.dto';

@Injectable()
export class OrganizationMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly organization: OrganizationService) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'organization' };
        this.registry.registerMany([
            { ...base, name: 'organizations_settings_get', description: 'Get the organization profile, defaults and branding.', permission: 'organizations.settings.manage', input: z.object({}), handler: (ctx) => this.organization.get(ctx) },
            { ...base, name: 'organizations_settings_update', description: 'Update the organization profile and defaults.', permission: 'organizations.settings.manage', sensitive: true, input: UpdateOrganizationSchema, handler: (ctx, a) => this.organization.update(ctx, a) },
            {
                ...base, name: 'organizations_organization_delete',
                description: 'Remove this whole organization for every member (01 §103). Its data stops being reachable at once and its stored files are deleted. Cannot be undone. Refused when it is the caller\'s only organization.',
                permission: 'organizations.organization.delete', sensitive: true, input: z.object({}), handler: (ctx) => this.organization.remove(ctx),
            },
            { ...base, resource_type: 'organization_module', name: 'organizations_modules_list', description: 'List modules and whether each is enabled.', permission: 'organizations.modules.manage', input: z.object({}), handler: (ctx) => this.organization.modules(ctx) },
        ]);
    }
}
