import { ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { MembersService } from './members.service';
import { MemberQuerySchema } from './dto/member-query.schema';
import { AssignRoleSchema, MemberBranchSchema, ModuleAccessSchema, OffboardMemberSchema, UpdateMemberSchema } from './dto/member.dto';
import { idInput } from '@/core/mcp/mcp.schemas';

/** Second key of a `@RequirePermission(a, b)` endpoint, checked like the REST guard does. */
function requireKey(ctx: OrgContext, key: string) {
    if (!ctx.can(key)) throw new ForbiddenException({ message: `You need the permission ${key}.`, code: 'permission_denied', permissions: [key] });
}

@Injectable()
export class MembersMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly members: MembersService,
    ) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'membership' };
        const moduleParam = z.object({ id: z.string().uuid().describe('ID of the membership.'), module: z.nativeEnum(ModuleKey).describe('Module key, e.g. CRM or ADMINISTRATION.') });
        this.registry.registerMany([
            { ...base, name: 'users_members_list', description: 'List members (search by name or email; filter by status, type, branch, team, role).', permission: 'users.members.read', input: MemberQuerySchema, handler: (ctx, a) => this.members.findAll(ctx, a) },
            { ...base, name: 'users_members_get', description: 'Get one member with roles, branches, teams and module access.', permission: 'users.members.read', input: idInput, handler: (ctx, a) => this.members.findOne(ctx, a.id) },
            {
                ...base,
                name: 'users_members_effective_permissions_get',
                description: 'Get what a member can actually do right now: each granted permission key with its scope and sources (roles, grants), denied keys and the modules they can open. Needs users.members.read and users.permissions.read.',
                permission: 'users.members.read',
                input: idInput,
                handler: (ctx, a) => {
                    requireKey(ctx, 'users.permissions.read');
                    return this.members.effectivePermissions(ctx, a.id);
                },
            },
            { ...base, name: 'users_members_update', description: 'Update a member\'s job title, membership type, default branch or default team. Send only the fields to change.', permission: 'users.members.manage', sensitive: true, input: UpdateMemberSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...dto }) => this.members.update(ctx, id, dto) },
            { ...base, name: 'users_members_suspend', description: 'Suspend a member.', permission: 'users.members.manage', sensitive: true, input: idInput, handler: (ctx, a) => this.members.suspend(ctx, a.id) },
            { ...base, name: 'users_members_mfa_reset', description: 'Reset a member’s two-step verification (removes their authenticator and recovery codes; they must enrol again). Needs human confirmation.', permission: 'users.members.manage', sensitive: true, input: idInput, handler: (ctx, a) => this.members.resetMfa(ctx, a.id) },
            {
                ...base,
                name: 'users_members_offboard',
                description: 'Offboard a member: revokes all role assignments, ends branch and team memberships and revokes their API keys. The membership stays (DEACTIVATED) and can be reactivated. To delete it, use users_members_remove.',
                permission: 'users.members.offboard',
                sensitive: true,
                input: OffboardMemberSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.members.offboard(ctx, id, dto),
            },
            { ...base, name: 'users_members_removal_preview', description: 'Before removing a member: what would be deleted, what stays, and any reason the removal cannot run.', permission: 'users.members.remove', input: idInput, handler: (ctx, a) => this.members.removalPreview(ctx, a.id) },
            { ...base, name: 'users_members_remove', description: 'Remove a member from the organization permanently (memberships, roles, links and personal settings are deleted; records they created stay; the user account stays). Never the last owner or yourself. Needs human confirmation.', permission: 'users.members.remove', sensitive: true, input: idInput, handler: (ctx, a) => this.members.remove(ctx, a.id) },
            { ...base, name: 'users_members_reactivate', description: 'Reactivate a suspended member.', permission: 'users.members.manage', sensitive: true, input: idInput, handler: (ctx, a) => this.members.reactivate(ctx, a.id) },
            {
                ...base, resource_type: 'role_assignment', name: 'users_roles_assign', description: 'Assign a role to a member with an optional scope and end date.', permission: 'users.roles.assign', sensitive: true,
                input: AssignRoleSchema, handler: (ctx, { membership_id, ...dto }) => this.members.assignRole(ctx, membership_id, dto),
            },
            {
                ...base,
                resource_type: 'role_assignment',
                name: 'users_roles_unassign',
                description: 'Revoke one role assignment of a member (kept as revoked for history; applies immediately). Assignment ids are on users_members_get.',
                permission: 'users.roles.assign',
                sensitive: true,
                input: z.object({ membership_id: z.string().uuid(), assignment_id: z.string().uuid() }),
                handler: (ctx, a) => this.members.removeRole(ctx, a.membership_id, a.assignment_id),
            },
            {
                ...base,
                resource_type: 'branch_member',
                name: 'users_members_branches_add',
                description: 'Add a member to a branch (or update their membership of it). is_primary makes it their primary branch; include_children extends access to child branches.',
                permission: 'organizations.branches.members.manage',
                sensitive: true,
                input: MemberBranchSchema.extend({ id: z.string().uuid().describe('ID of the membership.') }),
                handler: (ctx, { id, ...dto }) => this.members.addBranch(ctx, id, dto),
            },
            {
                ...base,
                resource_type: 'branch_member',
                name: 'users_members_branches_remove',
                description: 'End a member\'s membership of a branch (kept with an end date for history).',
                permission: 'organizations.branches.members.manage',
                sensitive: true,
                input: z.object({ id: z.string().uuid().describe('ID of the membership.'), branch_id: z.string().uuid() }),
                handler: (ctx, a) => this.members.removeBranch(ctx, a.id, a.branch_id),
            },
            {
                ...base,
                name: 'users_members_module_access_set',
                description: 'Set a per-member override for one module: enabled false blocks it for this member even when the organization has it enabled. Reset with users_members_module_access_reset.',
                permission: 'users.members.manage',
                sensitive: true,
                input: moduleParam.extend(ModuleAccessSchema.shape),
                handler: (ctx, a) => this.members.setModuleAccess(ctx, a.id, a.module, a.enabled),
            },
            {
                ...base,
                name: 'users_members_module_access_reset',
                description: 'Remove a member\'s override for one module so their access follows the organization setting again.',
                permission: 'users.members.manage',
                sensitive: true,
                input: moduleParam,
                handler: (ctx, a) => this.members.resetModuleAccess(ctx, a.id, a.module),
            },
        ]);
    }
}
