import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { RolesService } from './roles.service';
import { CreateRoleDto, DeleteRoleInput, DeleteRoleSchema, PublishRoleDto, RoleQuery, RoleQuerySchema, UpdateRoleDto } from './dto/role.dto';

@ApiTags('Admin · Roles')
@ApiBearerAuth()
@Controller('roles')
@UseGuards(JwtGuard, PermissionsGuard)
export class RolesController {
    constructor(private readonly roles: RolesService) { }

    @Get()
    @RequirePermission('users.roles.read')
    @ApiOperation({
        summary: 'List roles',
        description: [
            'Lists the roles you can assign or inspect: the platform\'s system roles (shared by every organization) followed by the organization\'s own custom roles.',
            '',
            'Use `source` to return only system roles (`templates`) or only custom roles (`custom`), and filter by `type` or `status`. `search` matches the name and description. Sorted by `name` by default; `created_at` and `updated_at` are also supported. Returns up to 100 roles per page by default.',
            '',
            'Each role includes `is_template`, `is_customized` (a system role whose permissions this organization changed) and `_count` with the number of permissions and of active assignments in this organization.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(RoleQuerySchema)) query: RoleQuery) {
        return this.roles.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('users.roles.read')
    @ApiParam({ name: 'id', description: 'ID of the role (UUID): a system role or one of the organization\'s custom roles.' })
    @ApiOperation({
        summary: 'Get a role',
        description: [
            'Returns a role with its full permission list (each with key, module, resource, action, sensitivity and `effect`), its 20 most recent published versions, the number of active assignments in this organization and the template it was cloned from.',
            '',
            'For a system role this organization has customized, `permissions` is the organization\'s set, `is_customized` is `true` and `customized_at` tells when it last changed. `is_editable` is `false` only for the Owner role. `404` `role_not_found` for a role of another organization.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.roles.findOne(ctx, id);
    }

    @Get(':id/versions/:version')
    @RequirePermission('users.roles.read')
    @ApiParam({ name: 'id', description: 'ID of the role (UUID): a system role or one of the organization\'s custom roles.' })
    @ApiParam({ name: 'version', description: 'Version number, starting at 1 for the first publish.', schema: { type: 'integer', minimum: 1 } })
    @ApiOperation({
        summary: 'Get a role version',
        description: 'Returns the snapshot taken when a role version was published: name, description, default scope, modules, the permission list (`permission_key`, `effect`, `conditions`), the publish note and who published it. Use it to compare versions or see what a role granted at a given time. `404` `role_version_not_found` when the version does not exist.',
    })
    findVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('version', ParseIntPipe) version: number) {
        return this.roles.findVersion(ctx, id, version);
    }

    @Post()
    @RequirePermission('users.roles.manage')
    @ApiOperation({
        summary: 'Create a custom role',
        description: [
            'Creates a custom role for the organization in `DRAFT` status. A draft grants nothing and cannot be assigned until it is published.',
            '',
            'Pass `template_role_id` to clone a system role or another role: its permissions, description, type, default scope and modules are copied unless you send your own. Without a template the role is an `ORGANIZATION` role scoped to the whole organization.',
            '',
            'You can only allow permissions you hold yourself. Records a `role.created` audit event and emits `users.role.created`. Returns the role as in get a role.',
            '',
            '**Errors.** `400` `unknown_permission`, `invalid_role_type`, `role_not_clonable` (customer portal roles); `403` `privilege_escalation`; `409` `role_conflict` when the name is already used.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateRoleDto) {
        return this.roles.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('users.roles.manage')
    @ApiParam({ name: 'id', description: 'ID of the role (UUID): a system role or one of the organization\'s custom roles.' })
    @ApiOperation({
        summary: 'Update a role',
        description: [
            'Updates a role. When you send `permissions`, the list replaces the whole current set.',
            '',
            '**Custom roles.** Any field can change. On a `PUBLISHED` role the changes apply immediately to everyone who holds it; publish again to record a new version. Deprecated roles cannot be edited (`409` `role_deprecated`).',
            '',
            '**System roles.** Only `permissions` can change, and only for this organization; other organizations keep the defaults. The change applies immediately and can be undone with the reset endpoint. Sending other fields returns `400` `role_template_fields_read_only`; the Owner role cannot be changed (`403` `role_template_locked`).',
            '',
            'New allowed permissions must be ones you hold yourself (`403` `privilege_escalation`); permissions already in the role may stay. Records a `role.updated` or `role.template_customized` audit event and emits `users.role.updated`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoleDto) {
        return this.roles.update(ctx, id, dto);
    }

    @Post(':id/publish')
    @HttpCode(200)
    @RequirePermission('users.roles.manage')
    @ApiParam({ name: 'id', description: 'ID of the role (UUID): a system role or one of the organization\'s custom roles.' })
    @ApiOperation({
        summary: 'Publish a role',
        description: [
            'Publishes a custom role: its status becomes `PUBLISHED`, its version number goes up by one and a snapshot of its name, scope, modules and permissions is saved as a role version with your optional `note`. A published role can be assigned, and its permissions apply right away to everyone who holds it.',
            '',
            'Records a `role.published` audit event and emits `users.role.published`. `403` `role_template_read_only` for system roles (always published); `409` `role_deprecated` for deprecated roles.',
        ].join('\n'),
    })
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PublishRoleDto) {
        return this.roles.publish(ctx, id, dto.note);
    }

    @Post(':id/reset')
    @HttpCode(200)
    @RequirePermission('users.roles.manage')
    @ApiParam({ name: 'id', description: 'ID of the role (UUID): a system role or one of the organization\'s custom roles.' })
    @ApiOperation({
        summary: 'Reset a system role',
        description: "Removes this organization's changes to a system role so it grants the platform's default permissions again. Takes effect immediately for everyone holding the role. Records a `role.template_reset` audit event when there was something to reset; otherwise it returns the role unchanged. `400` `role_not_template` for custom roles.",
    })
    reset(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.roles.resetTemplate(ctx, id);
    }

    @Post(':id/deprecate')
    @HttpCode(200)
    @RequirePermission('users.roles.manage')
    @ApiParam({ name: 'id', description: 'ID of the role (UUID): a system role or one of the organization\'s custom roles.' })
    @ApiOperation({
        summary: 'Deprecate a role',
        description: 'Marks a custom role as `DEPRECATED`. It can no longer be assigned, edited or published; members who already hold it keep its permissions until their assignment is removed. Deprecating a role twice is a no-op. Records a `role.deprecated` audit event and emits `users.role.deprecated`. `403` `role_template_read_only` for system roles.',
    })
    deprecate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.roles.deprecate(ctx, id);
    }

    @Get(':id/usage')
    @RequirePermission('users.roles.read')
    @ApiParam({ name: 'id', description: 'ID of one of the organization\'s custom roles (UUID).' })
    @ApiOperation({
        summary: 'See who uses a role before deleting it',
        description: [
            'Lists the active assignments of a custom role in this organization: each member (with `user`) or service account holding it, its scope (`scope_type`, `scope_id`, and `scope_label` with the branch, team, project or customer name), `valid_until` and `from_sso` (granted by an SSO group mapping).',
            '',
            'Also counts the `pending_invitations` that offer the role, the `sso_group_mappings` that grant it (deleted with the role) and the `customer_portal_members` on it. Use it to build the decisions for `DELETE /roles/:id`. `403` `role_template_read_only` for system roles.',
        ].join('\n'),
    })
    usage(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.roles.usage(ctx, id);
    }

    @Delete(':id')
    @RequirePermission('users.roles.manage')
    @ApiParam({ name: 'id', description: 'ID of one of the organization\'s custom roles (UUID).' })
    @ApiOperation({
        summary: 'Delete a custom role',
        description: [
            'Deletes a custom role (draft, published or deprecated) with its permissions, versions and SSO group mappings. System roles cannot be deleted (`403` `role_template_read_only`).',
            '',
            '**People who hold it.** Send one decision per active assignment (see `GET /roles/:id/usage`) in `assignments`: a `role_id` that replaces it at the same scope and end date, or `null` to remove the role from that member or service account. Answers `409` `role_in_use` (with the undecided `assignment_ids`) when any is missing. Replacement roles must be published and assignable, may not be the deleted role and may grant nothing you do not hold; moving people needs `users.roles.assign`. `409` `last_owner` when the organization would be left without an owner.',
            '',
            '**Invitations.** When pending invitations offer the role, `invitation_role_id` is required: the role they offer instead, or `null` to cancel them (`409` `role_in_use_invitations`). Roles used by customer portal members cannot be deleted (`409` `role_in_use_portal`).',
            '',
            'Returns how many assignments were `moved` or `removed` and how many invitations were moved or cancelled. Permission changes apply immediately. Records a `role.deleted` audit event and emits `users.role.deleted`.',
        ].join('\n'),
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(DeleteRoleSchema)) dto: DeleteRoleInput) {
        return this.roles.remove(ctx, id, dto);
    }
}
