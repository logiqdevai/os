import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ServiceAccountStatus } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ServiceAccountsService } from './service-accounts.service';
import { CreateServiceAccountDto, ServiceAccountQuery, ServiceAccountQuerySchema, ServiceAccountRoleDto, UpdateServiceAccountDto } from './dto/service-account.dto';

const MANAGE = 'organizations.service_accounts.manage';
const ID_PARAM = { name: 'id', description: 'ID of the service account (UUID).' };
const STATUS_ERR = 'Answers `409` `service_account_revoked` for a revoked account; an account already in the target status is returned unchanged.';

@ApiTags('Admin · Service accounts')
@ApiBearerAuth()
@Controller('service-accounts')
@UseGuards(JwtGuard, PermissionsGuard)
export class ServiceAccountsController {
    constructor(private readonly accounts: ServiceAccountsService) { }

    @Get()
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'List service accounts',
        description: 'Lists the organization\'s service accounts, newest first by default (`order_by` accepts `name` or `created_at`). Filter by `status`; `search` matches the name and purpose. Each entry includes its owner, active role assignments (role name and scope type) and the number of active API keys in `_count.api_keys`.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ServiceAccountQuerySchema)) query: ServiceAccountQuery) {
        return this.accounts.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Get a service account',
        description: 'Returns one service account with its owner, active role assignments (with role name and type), every API key it has had (prefix, scopes, expiry, last use and revocation; never the key itself) and `permission_count`, the number of permissions it effectively holds through its roles. Answers `404` `service_account_not_found` when it does not belong to your organization.',
    })
    @ApiParam(ID_PARAM)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.accounts.findOne(ctx, id);
    }

    @Post()
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Create a service account',
        description: [
            'Creates a non-human identity for an integration, automation or AI agent. It has no permissions until it holds a role, and it authenticates with API keys created for it.',
            '',
            'The owner is `owner_membership_id`, or you when omitted. Pass `role_id` (with `scope_type` and `scope_id`) to assign a role in the same request; the role must be published, must not be a customer portal role and must not grant permissions you do not hold yourself.',
            '',
            'Errors: `400` `invalid_expiry` for an expiry in the past; `404` `membership_not_found`, `role_not_found` or `scope_not_found`; `400` `role_not_assignable`, `role_not_published` or `scope_required`; `403` `privilege_escalation`; `409` `service_account_conflict` when the name is taken. Records a `service_account.created` audit event and publishes `organizations.service_account.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateServiceAccountDto) {
        return this.accounts.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Update a service account',
        description: 'Changes the name, purpose, owner or expiry of a service account; only the fields you send change. Roles are managed through the role assignment endpoints. Answers `400` `invalid_expiry` for an expiry that is not in the future, `404` `membership_not_found` for an unknown owner and `409` `service_account_conflict` when the name is taken. Records a `service_account.updated` audit event with the previous values.',
    })
    @ApiParam(ID_PARAM)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateServiceAccountDto) {
        return this.accounts.update(ctx, id, dto);
    }

    @Post(':id/suspend')
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Suspend a service account',
        description: 'Temporarily blocks a service account: requests with its API keys are refused until it is reactivated. Keys are not revoked. ' + STATUS_ERR + ' Records a `service_account.suspended` audit event and publishes `organizations.service_account.suspended`.',
    })
    @ApiParam(ID_PARAM)
    suspend(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.accounts.setStatus(ctx, id, ServiceAccountStatus.SUSPENDED);
    }

    @Post(':id/reactivate')
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Reactivate a service account',
        description: 'Returns a suspended service account to `ACTIVE`, so its API keys work again. ' + STATUS_ERR + ' Records a `service_account.updated` audit event and publishes `organizations.service_account.active`.',
    })
    @ApiParam(ID_PARAM)
    reactivate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.accounts.setStatus(ctx, id, ServiceAccountStatus.ACTIVE);
    }

    @Post(':id/revoke')
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Revoke a service account',
        description: 'Permanently disables a service account and revokes all of its active API keys in the same step. This cannot be undone: a revoked account cannot be reactivated or given roles. ' + STATUS_ERR + ' Records a `service_account.revoked` audit event and publishes `organizations.service_account.revoked`.',
    })
    @ApiParam(ID_PARAM)
    revoke(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.accounts.setStatus(ctx, id, ServiceAccountStatus.REVOKED);
    }

    @Post(':id/role-assignments')
    @RequirePermission(MANAGE, 'users.roles.assign')
    @ApiOperation({
        summary: 'Assign a role to a service account',
        description: [
            'Grants a role to the service account at a scope: the whole organization (default), a branch, branch hierarchy, team, project, customer or resource. Set `valid_until` for a temporary grant. Returns the new assignment with the role name.',
            '',
            'The role must be published, must not be a customer portal role and must not grant permissions you do not hold yourself. Errors: `409` `service_account_revoked`; `404` `role_not_found` or `scope_not_found`; `400` `role_not_assignable`, `role_not_published` or `scope_required`; `403` `privilege_escalation`. Records a `membership.role_assigned` audit event and publishes `users.role.assigned`.',
        ].join('\n'),
    })
    @ApiParam(ID_PARAM)
    assignRole(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ServiceAccountRoleDto) {
        return this.accounts.assignRole(ctx, id, dto);
    }

    @Delete(':id/role-assignments/:assignmentId')
    @RequirePermission(MANAGE, 'users.roles.assign')
    @ApiOperation({
        summary: 'Remove a role from a service account',
        description: 'Revokes one role assignment of the service account; the permissions it granted stop applying immediately. Answers `404` `role_assignment_not_found` when the assignment does not exist, belongs to another account or is already revoked. Records a `membership.role_removed` audit event and publishes `users.role.removed`.',
    })
    @ApiParam(ID_PARAM)
    @ApiParam({ name: 'assignmentId', description: 'ID of the role assignment (UUID), from the service account\'s `role_assignments`.' })
    removeRole(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('assignmentId', ParseUUIDPipe) assignmentId: string) {
        return this.accounts.removeRole(ctx, id, assignmentId);
    }
}
