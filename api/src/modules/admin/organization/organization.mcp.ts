import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { OrganizationService } from './organization.service';
import { OrganizationLogoService } from './organization-logo.service';
import { LogoVariantSchema, ModuleKeySchema, ModuleToggleSchema, UpdateBrandingSchema, UpdateOrganizationSchema } from './dto/organization.dto';

/** Logo upload is multipart (REST / UI only); removing a logo is a tool. */
@Injectable()
export class OrganizationMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly organization: OrganizationService,
        private readonly logos: OrganizationLogoService,
    ) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'organization' };
        this.registry.registerMany([
            { ...base, name: 'organizations_settings_get', description: 'Get the organization profile, defaults and branding.', permission: 'organizations.settings.manage', any_permissions: ['organizations.branding.manage'], input: z.object({}), handler: (ctx) => this.organization.get(ctx) },
            { ...base, name: 'organizations_settings_update', description: 'Update the organization profile and defaults.', permission: 'organizations.settings.manage', sensitive: true, input: UpdateOrganizationSchema, handler: (ctx, a) => this.organization.update(ctx, a) },
            {
                ...base, name: 'organizations_organization_delete',
                description: 'Remove this whole organization for every member (01 §103). Its data stops being reachable at once and its stored files are deleted. Cannot be undone. Refused when it is the caller\'s only organization.',
                permission: 'organizations.organization.delete', sensitive: true, input: z.object({}), handler: (ctx) => this.organization.remove(ctx),
            },
            {
                ...base,
                name: 'organizations_branding_update',
                description: 'Update branding: primary and accent colors, email/document footer, and whether branding applies to the customer portal and documents. Send only the fields to change.',
                permission: 'organizations.branding.manage',
                sensitive: true,
                input: UpdateBrandingSchema,
                handler: (ctx, a) => this.organization.updateBranding(ctx, a),
            },
            {
                ...base,
                name: 'organizations_branding_logo_remove',
                description: 'Remove the light or dark logo of the organization. Uploading a logo is done in the app.',
                permission: 'organizations.branding.manage',
                sensitive: true,
                input: z.object({ variant: LogoVariantSchema.describe('light or dark.') }),
                handler: (ctx, a) => this.logos.remove(ctx, a.variant),
            },
            { ...base, resource_type: 'organization_module', name: 'organizations_modules_list', description: 'List modules and whether each is enabled.', permission: 'organizations.modules.manage', input: z.object({}), handler: (ctx) => this.organization.modules(ctx) },
            {
                ...base,
                resource_type: 'organization_module',
                name: 'organizations_modules_set',
                description: 'Enable or disable a module for the whole organization (enabled true/false). Disabling hides the module and its tools from every member.',
                permission: 'organizations.modules.manage',
                sensitive: true,
                input: ModuleToggleSchema.extend({ module: ModuleKeySchema.describe('Module key, e.g. CRM.') }),
                handler: (ctx, a) => this.organization.setModule(ctx, a.module, a.enabled),
            },
        ]);
    }
}
