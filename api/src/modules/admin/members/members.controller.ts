import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ModuleKey } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { MembersService } from './members.service';
import { AssignRoleDto, MemberBranchDto, ModuleAccessDto, ModuleKeyParam, OffboardMemberDto, UpdateMemberDto } from './dto/member.dto';
import { MemberQuery, MemberQuerySchema } from './dto/member-query.schema';

@ApiTags('Admin · Members')
@ApiBearerAuth()
@Controller('members')
@UseGuards(JwtGuard, PermissionsGuard)
export class MembersController {
    constructor(private readonly members: MembersService) { }

    @Get()
    @RequirePermission('users.members.read')
    @ApiOperation({
        summary: 'List members',
        description: [
            'Lists the people who belong to the organization, with their user profile, MFA status, last sign-in, current branches, teams and active role assignments.',
            '',
            '**Filters.** `status`, `type`, `branch_id` and `team_id` (current memberships only) and `role_id` (active role assignments only). `search` matches email, display name, first name, last name and job title. Sort with `order_by`: `joined_at` (default), `last_active_at` or `created_at`.',
            '',
            '**Visibility.** If your `users.members.read` permission is scoped to branches or teams, you only see members of those branches or teams, plus yourself.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(MemberQuerySchema)) query: MemberQuery) {
        return this.members.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('users.members.read')
    @ApiOperation({
        summary: 'Get a member',
        description: [
            'Returns one member with everything that shapes their access: user profile (with `has_password`, never the password), current branches and teams, role assignments that are not revoked (including expired and future ones, with `valid_from` and `valid_until`), per-member module overrides, branches they manage and the linked employee record.',
            '',
            'Also includes `is_owner`, `is_self` and `mfa_factors`: whether an authenticator app is set up and how many recovery codes remain. Factor secrets are never returned.',
            '',
            'If your `users.members.read` permission is scoped to branches or teams, you only see members of those branches or teams (and yourself); other members answer `404` `membership_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.members.findOne(ctx, id);
    }

    @Get(':id/effective-permissions')
    @RequirePermission('users.members.read', 'users.permissions.read')
    @ApiOperation({
        summary: "Get a member's effective permissions",
        description: [
            'Computes what the member can actually do right now, using the same authorization service that checks every request.',
            '',
            '- `permissions`: each granted key with its effective `scope` and the `sources` behind it (role assignments and direct grants, with effect and scope).',
            '- `denied`: keys that a role or grant mentions but that are not granted because of a `DENY`.',
            '- `modules`: the modules the member can open.',
            '',
            'Expired role assignments and grants are left out. Roles your organization edited are evaluated with the edited permission set. If your `users.members.read` permission is scoped to branches or teams, you only see members of those branches or teams (and yourself); other members answer `404` `membership_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    effective(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.members.effectivePermissions(ctx, id);
    }

    @Patch(':id')
    @RequirePermission('users.members.manage')
    @ApiOperation({
        summary: 'Update a member',
        description: [
            "Updates a member's job title, membership type, default branch and default team. Only the fields you send change. The default branch and team only preselect navigation and new records; they never restrict permissions.",
            '',
            'Changing `type` to or from `EXTERNAL_COLLABORATOR` or `GUEST` also requires `users.external_collaborators.manage` (`403` `permission_denied` otherwise), the same rule as inviting.',
            '',
            'Records a `membership.updated` audit event with before and after values and emits `users.member.updated`. `404` `scope_not_found` when the default branch or team does not belong to the organization.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMemberDto) {
        return this.members.update(ctx, id, dto);
    }

    @Post(':id/suspend')
    @HttpCode(200)
    @RequirePermission('users.members.manage')
    @ApiOperation({
        summary: 'Suspend a member',
        description: [
            'Suspends an active member. Their access to this organization stops immediately; roles, branches and teams are kept so you can reactivate them later without reconfiguring.',
            '',
            'Records a `membership.suspended` audit event and emits `users.member.suspended`.',
            '',
            '**Errors.** `400` `cannot_suspend_self`; `409` `membership_not_active` when the member is not active; `409` `last_owner` when this would leave the organization without an active owner.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    suspend(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.members.suspend(ctx, id);
    }

    @Post(':id/reactivate')
    @HttpCode(200)
    @RequirePermission('users.members.manage')
    @ApiOperation({
        summary: 'Reactivate a member',
        description: [
            'Returns a suspended or offboarded member to `ACTIVE`. Reactivating a suspended member restores their access as it was. An offboarded member comes back without roles, branches or teams (offboarding ended them), so assign access again afterwards.',
            '',
            'Reactivating an already active member returns it unchanged. Records a `membership.reactivated` audit event and emits `users.member.reactivated`. `409` `membership_invited` when the member has not accepted their invitation yet.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    reactivate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.members.reactivate(ctx, id);
    }

    @Post(':id/mfa/reset')
    @HttpCode(200)
    @RequirePermission('users.members.manage')
    @ApiOperation({
        summary: "Reset a member's two-step verification",
        description: [
            "Removes the member's authenticator app and recovery codes so they set up two-step verification again, for example after losing their phone. The member is notified.",
            '',
            'Records a `user.mfa_disabled` audit event and emits `users.member.mfa_reset`. Returns `{ success: true, mfa_enabled: false }`.',
            '',
            '**Errors.** `400` `cannot_reset_own_mfa` for your own account; `403` `owner_mfa_reset_forbidden` when the member is an owner and you are not; `409` `mfa_not_enabled` when the member has no two-step verification.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    resetMfa(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.members.resetMfa(ctx, id);
    }

    @Post(':id/offboard')
    @HttpCode(200)
    @RequirePermission('users.members.offboard')
    @ApiOperation({
        summary: 'Offboard a member',
        description: [
            "Ends a member's access everywhere in one transaction: all role assignments are revoked, branch and team memberships ended, and the member's API keys revoked. The membership becomes `DEACTIVATED` but stays, together with everything they created, so it can be reactivated later. To delete the membership entirely, remove the member instead.",
            '',
            'The returned membership carries an `offboarding` summary (who, when, `reason` and the counts of roles, branches, teams and API keys ended). Records a `membership.offboarded` audit event and emits `users.member.offboarded`.',
            '',
            '**Errors.** `400` `cannot_offboard_self`; `409` `membership_deactivated` when already offboarded; `409` `last_owner` when this would leave the organization without an owner.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    offboard(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: OffboardMemberDto) {
        return this.members.offboard(ctx, id, dto);
    }

    @Get(':id/removal-preview')
    @RequirePermission('users.members.remove')
    @ApiOperation({
        summary: 'Preview removing a member',
        description: [
            'Shows what removing the member would do, without changing anything. Call it before removing a member to confirm the impact.',
            '',
            '- `deleted`: counts of what goes with the membership (active role assignments, permission grants, active API keys, branch, team and project memberships, task assignments, channel memberships, notifications, calendars).',
            '- `kept`: counts of records that stay with an empty owner or author (time entries, companies, deals, tasks, documents, messages).',
            '- `employee`: the linked HR record, which is deleted with the member.',
            '- `blockers`: reasons the removal cannot run for you, each with a `code`: `cannot_remove_self`, `last_owner`, `owner_removal_forbidden` or `employee_record_requires_permission` (deleting a member with an HR record also needs `employees.employees.delete`). An empty list means you can remove the member.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    removalPreview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.members.removalPreview(ctx, id);
    }

    @Delete(':id')
    @RequirePermission('users.members.remove')
    @ApiOperation({
        summary: 'Remove a member',
        description: [
            'Permanently removes a member from the organization. Unlike offboarding, this cannot be undone: the membership is deleted together with its role assignments, grants, branch, team and project links, module access, API keys, personal settings, notifications and linked HR record.',
            '',
            'Records the member created or owns stay, with their owner or author left empty. The user account itself stays, so the person keeps access to other organizations; this organization stops being their default. Returns `{ success: true }`. Records a `membership.removed` audit event and emits `users.member.removed`.',
            '',
            '**Errors.** The first blocker from the removal preview: `400` `cannot_remove_self`, `409` `last_owner`, `403` `owner_removal_forbidden` or `403` `employee_record_requires_permission`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.members.remove(ctx, id);
    }

    @Post(':id/role-assignments')
    @RequirePermission('users.roles.assign')
    @ApiOperation({
        summary: 'Assign a role to a member',
        description: [
            'Gives the member a role at a scope: the whole organization (default) or one branch, branch with its children, team, project, customer or resource. Set `valid_until` for temporary access that ends on its own. Returns the new assignment.',
            '',
            'The role must be published, not a customer portal role, and grant nothing you do not hold yourself. Records a `membership.role_assigned` audit event (plus `membership.admin_promoted` for administrator roles) and emits `users.role.assigned`. Permission changes apply immediately.',
            '',
            '**Errors.** `409` `role_already_assigned` for the same role and scope; `409` `membership_deactivated`; `403` `privilege_escalation`; `400` `role_not_published`, `role_not_assignable`, `scope_required`, `invalid_valid_until`; `404` `role_not_found`, `scope_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    assignRole(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignRoleDto) {
        return this.members.assignRole(ctx, id, dto);
    }

    @Delete(':id/role-assignments/:assignmentId')
    @RequirePermission('users.roles.assign')
    @ApiOperation({
        summary: 'Remove a role assignment',
        description: [
            "Revokes one of the member's role assignments. The assignment is kept as revoked for history and permission changes apply immediately. Returns `{ success: true }`.",
            '',
            'Records a `membership.role_removed` audit event (plus `membership.admin_removed` for administrator roles) and emits `users.role.removed`. `409` `last_owner` when removing the last owner role in the organization; `404` `role_assignment_not_found` when the assignment does not exist or is already revoked.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    @ApiParam({ name: 'assignmentId', description: 'ID of the role assignment to remove (UUID).' })
    removeRole(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('assignmentId', ParseUUIDPipe) assignmentId: string) {
        return this.members.removeRole(ctx, id, assignmentId);
    }

    @Post(':id/branches')
    @RequirePermission('organizations.branches.members.manage')
    @ApiOperation({
        summary: 'Add a member to a branch',
        description: [
            'Adds the member to a branch, or updates their existing membership of it. A member removed from the branch earlier is added back. Branch membership drives branch-scoped visibility.',
            '',
            'With `is_primary: true` this becomes their primary branch and any previous primary flag is cleared. With `include_children: true` their branch access also covers its child branches. Returns the branch membership.',
            '',
            'Records a `membership.branch_assigned` audit event and emits `users.member.branch_assigned`. `404` `scope_not_found` when the branch does not belong to the organization.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    addBranch(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MemberBranchDto) {
        return this.members.addBranch(ctx, id, dto);
    }

    @Delete(':id/branches/:branchId')
    @RequirePermission('organizations.branches.members.manage')
    @ApiOperation({
        summary: 'Remove a member from a branch',
        description: [
            "Ends the member's membership of a branch (kept with an end date for history) and clears its primary flag. Returns `{ success: true }`.",
            '',
            'Records a `membership.branch_removed` audit event and emits `users.member.branch_removed`. `404` `branch_member_not_found` when the member is not currently in the branch.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    @ApiParam({ name: 'branchId', description: 'ID of the branch (UUID).' })
    removeBranch(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('branchId', ParseUUIDPipe) branchId: string) {
        return this.members.removeBranch(ctx, id, branchId);
    }

    @Put(':id/module-access/:module')
    @RequirePermission('users.members.manage')
    @ApiOperation({
        summary: "Set a member's module access",
        description: [
            "Sets a per-member override for one module on top of the organization's enabled modules. `enabled: false` blocks the module for this member even when the organization has it enabled. Returns the override.",
            '',
            'Records a `membership.module_enabled` or `membership.module_disabled` audit event and emits `users.member.module_access_changed`. `400` `owner_needs_admin` when blocking `ADMINISTRATION` for an owner.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    @ApiParam({ name: 'module', description: 'Module key, for example `CRM` or `ADMINISTRATION`.' })
    setModule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('module', new ZodValidationPipe(ModuleKeyParam)) module: ModuleKey, @Body() dto: ModuleAccessDto) {
        return this.members.setModuleAccess(ctx, id, module, dto.enabled);
    }

    @Delete(':id/module-access/:module')
    @RequirePermission('users.members.manage')
    @ApiOperation({
        summary: "Reset a member's module access",
        description: [
            "Removes the member's override for one module, so their access follows the organization setting again. Succeeds even when there was no override. Returns `{ success: true }` and records a `membership.module_enabled` audit event with `reset: true`.",
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the membership (UUID).' })
    @ApiParam({ name: 'module', description: 'Module key, for example `CRM` or `ADMINISTRATION`.' })
    resetModule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('module', new ZodValidationPipe(ModuleKeyParam)) module: ModuleKey) {
        return this.members.resetModuleAccess(ctx, id, module);
    }
}
