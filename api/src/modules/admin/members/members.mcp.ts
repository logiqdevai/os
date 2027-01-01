import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { MembersService } from './members.service';
import { MemberQuerySchema } from './dto/member-query.schema';
import { AssignRoleSchema } from './dto/member.dto';
import { idInput } from '@/core/mcp/mcp.schemas';

@Injectable()
export class MembersMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly members: MembersService,
    ) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'membership' };
        this.registry.registerMany([
            { ...base, name: 'users_members_list', description: 'List members (search by name or email; filter by status, type, branch, team, role).', permission: 'users.members.read', input: MemberQuerySchema, handler: (ctx, a) => this.members.findAll(ctx, a) },
            { ...base, name: 'users_members_get', description: 'Get one member with roles, branches, teams and module access.', permission: 'users.members.read', input: idInput, handler: (ctx, a) => this.members.findOne(ctx, a.id) },
            { ...base, name: 'users_members_suspend', description: 'Suspend a member.', permission: 'users.members.manage', sensitive: true, input: idInput, handler: (ctx, a) => this.members.suspend(ctx, a.id) },
            { ...base, name: 'users_members_mfa_reset', description: 'Reset a member’s two-step verification (removes their authenticator and recovery codes; they must enrol again). Needs human confirmation.', permission: 'users.members.manage', sensitive: true, input: idInput, handler: (ctx, a) => this.members.resetMfa(ctx, a.id) },
            { ...base, name: 'users_members_removal_preview', description: 'Before removing a member: what would be deleted, what stays, and any reason the removal cannot run.', permission: 'users.members.remove', input: idInput, handler: (ctx, a) => this.members.removalPreview(ctx, a.id) },
            { ...base, name: 'users_members_remove', description: 'Remove a member from the organization permanently (memberships, roles, links and personal settings are deleted; records they created stay; the user account stays). Never the last owner or yourself. Needs human confirmation.', permission: 'users.members.remove', sensitive: true, input: idInput, handler: (ctx, a) => this.members.remove(ctx, a.id) },
            { ...base, name: 'users_members_reactivate', description: 'Reactivate a suspended member.', permission: 'users.members.manage', sensitive: true, input: idInput, handler: (ctx, a) => this.members.reactivate(ctx, a.id) },
            {
                ...base, resource_type: 'role_assignment', name: 'users_roles_assign', description: 'Assign a role to a member with an optional scope and end date.', permission: 'users.roles.assign', sensitive: true,
                input: AssignRoleSchema, handler: (ctx, { membership_id, ...dto }) => this.members.assignRole(ctx, membership_id, dto),
            },
        ]);
    }
}
