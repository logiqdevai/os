import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { RolesService } from './roles.service';
import { CreateRoleSchema, DeleteRoleSchema, RoleQuerySchema, UpdateRoleSchema } from './dto/role.dto';

@Injectable()
export class RolesMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly roles: RolesService) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'role' };
        this.registry.registerMany([
            { ...base, name: 'users_roles_list', description: 'List role templates and custom roles.', permission: 'users.roles.read', input: RoleQuerySchema, handler: (ctx, a) => this.roles.findAll(ctx, a) },
            { ...base, name: 'users_roles_get', description: 'Get a role with its permissions and versions.', permission: 'users.roles.read', input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.roles.findOne(ctx, a.id) },
            { ...base, name: 'users_roles_version_get', description: 'Get one published version of a role with the permissions it had.', permission: 'users.roles.read', input: z.object({ id: z.string().uuid(), version: z.number().int().min(1) }), handler: (ctx, a) => this.roles.findVersion(ctx, a.id, a.version) },
            { ...base, name: 'users_roles_create', description: 'Create a draft custom role, optionally cloned from a template.', permission: 'users.roles.manage', sensitive: true, input: CreateRoleSchema, handler: (ctx, a) => this.roles.create(ctx, a) },
            { ...base, name: 'users_roles_update', description: "Edit a role. For a custom role: name, description, scope and permissions (draft until published). For a system role: only its permissions, for this organization, effective immediately.", permission: 'users.roles.manage', sensitive: true, input: UpdateRoleSchema, handler: (ctx, { id, ...dto }) => this.roles.update(ctx, id, dto) },
            { ...base, name: 'users_roles_reset', description: "Reset a system role to the platform's default permissions.", permission: 'users.roles.manage', sensitive: true, input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.roles.resetTemplate(ctx, a.id) },
            { ...base, name: 'users_roles_publish', description: 'Publish a custom role so it takes effect.', permission: 'users.roles.manage', sensitive: true, input: z.object({ id: z.string().uuid(), note: z.string().max(500).optional() }), handler: (ctx, a) => this.roles.publish(ctx, a.id, a.note) },
            { ...base, name: 'users_roles_deprecate', description: 'Mark a custom role DEPRECATED: it can no longer be assigned, edited or published; current holders keep it until their assignment is removed.', permission: 'users.roles.manage', sensitive: true, input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.roles.deprecate(ctx, a.id) },
            { ...base, name: 'users_roles_usage', description: 'Who holds a custom role (members, service accounts, scopes) and the pending invitations and SSO group mappings that use it, before deleting it.', permission: 'users.roles.read', input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.roles.usage(ctx, a.id) },
            { ...base, name: 'users_roles_delete', description: 'Delete a custom role. Give every current holder a replacement role (or null to remove it) in `assignments`, and `invitation_role_id` (or null to cancel) when pending invitations offer it. Moving people needs users.roles.assign.', permission: 'users.roles.manage', sensitive: true, input: DeleteRoleSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...dto }) => this.roles.remove(ctx, id, dto) },
        ]);
    }
}
