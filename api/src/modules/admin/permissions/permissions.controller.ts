import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { PermissionsService } from './permissions.service';
import { CreateGrantDto, GrantQuery, GrantQuerySchema, PermissionQuery, PermissionQuerySchema, SimulateDto } from './dto/permission.dto';

@ApiTags('Admin · Permissions')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class PermissionsController {
    constructor(private readonly permissions: PermissionsService) { }

    @Get('permissions')
    @RequirePermission('users.permissions.read')
    @ApiOperation({
        summary: 'List permissions',
        description: [
            'Lists the permission catalog: every permission key the platform knows, sorted by module and key. The catalog is defined by the platform and cannot be changed through the API; roles and grants refer to these keys.',
            '',
            'Filter by `module` or `sensitive`, and use `search` to match the key or description. Up to 2000 entries are returned per page by default, so one call usually returns the whole catalog.',
            '',
            'Each entry includes `key`, `module`, `resource`, `action`, `description`, `is_sensitive`, `is_field_level`, `roles_using` (system and organization roles that allow it) and `held`, which tells whether you hold the permission yourself.',
        ].join('\n'),
    })
    catalog(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PermissionQuerySchema)) query: PermissionQuery) {
        return this.permissions.catalog(ctx, query);
    }

    @Post('permissions/simulate')
    @HttpCode(200)
    @RequirePermission('users.permissions.simulate')
    @ApiOperation({
        summary: 'Simulate access for a member',
        description: [
            'Explains whether a member holds a permission and why, without changing anything. Use it to debug access problems before editing roles or grants.',
            '',
            'The response contains `allowed`, a `reason` (`allowed`, `out_of_scope`, `membership_inactive` or the reason the permission is refused), the effective `scope`, and a list of `steps` that were checked: membership active, module enabled for the member, an allowing role or grant, no deny (deny always wins). `sources` lists every role assignment and direct grant that mentions the permission, including draft roles, which never grant access.',
            '',
            'Pass `branch_id`, `team_id` or `project_id` to also check whether a record in that location is inside the member\'s scope; the result is returned in `in_scope`.',
            '',
            '`400` `unknown_permission` for a key that is not in the catalog; `404` `membership_not_found` for a member outside the organization.',
        ].join('\n'),
    })
    simulate(@CurrentOrg() ctx: OrgContext, @Body() dto: SimulateDto) {
        return this.permissions.simulate(ctx, dto);
    }

    @Get('permission-grants')
    @RequirePermission('users.permissions.read')
    @ApiOperation({
        summary: 'List permission grants',
        description: [
            'Lists the direct permission grants and denies given to individual members, on top of their roles. Revoked grants are left out; grants whose `valid_until` has passed are still listed.',
            '',
            'Filter by `membership_id` or `effect`, and use `search` to match the permission key. Sortable by `created_at` (default) or `valid_until`. Each grant includes the permission (`key`, `module`, `is_sensitive`, `description`) and the member with their user profile.',
        ].join('\n'),
    })
    grants(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(GrantQuerySchema)) query: GrantQuery) {
        return this.permissions.grants(ctx, query);
    }

    @Post('permission-grants')
    @RequirePermission('users.permissions.grant')
    @ApiOperation({
        summary: 'Grant or deny a permission',
        description: [
            'Gives one member a single permission (`effect: ALLOW`) or explicitly takes it away (`effect: DENY`), independent of their roles. A deny always wins over any role or grant that allows the same permission.',
            '',
            'The grant applies to the whole organization unless you pass `scope_type` and `scope_id` (for example one branch or team). Set `valid_until` for temporary access. The change takes effect immediately, records a `membership.permission_granted` audit event and emits `users.permission.granted`.',
            '',
            '**Errors.**',
            '- `400` `unknown_permission`: the key is not in the catalog.',
            '- `403` `privilege_escalation`: you can only allow permissions you hold yourself.',
            '- `400` `self_lockout`: you cannot deny yourself `users.permissions.grant` or `users.roles.assign`.',
            '- `409` `last_owner`: denying ownership to the last owner.',
            '- `400` `scope_required`, `404` `scope_not_found`, `400` `invalid_valid_until` (must be in the future).',
        ].join('\n'),
    })
    createGrant(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateGrantDto) {
        return this.permissions.createGrant(ctx, dto);
    }

    @Delete('permission-grants/:id')
    @RequirePermission('users.permissions.grant')
    @ApiParam({ name: 'id', description: 'ID of the permission grant (UUID).' })
    @ApiOperation({
        summary: 'Revoke a permission grant',
        description: 'Revokes a direct allow or deny so the member falls back to what their roles give them. The grant is kept as revoked for the history. Takes effect immediately, records a `membership.permission_revoked` audit event and emits `users.permission.revoked`. `404` `grant_not_found` if the grant does not exist or is already revoked.',
    })
    revokeGrant(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.permissions.revokeGrant(ctx, id);
    }
}
