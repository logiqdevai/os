import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { DelegationsService } from './delegations.service';
import { CreateDelegationInput, CreateDelegationSchema, DelegationQuery, DelegationQuerySchema, RevokeDelegationInput, RevokeDelegationSchema } from './dto/delegation.dto';
import { AdminBody } from '@/shared/pipes/zod-body.pipe';

/** Temporary delegations (01 §94). Organization-wide holders see all; others only their own. */
@ApiTags('Admin · Delegations')
@ApiBearerAuth()
@Controller('delegations')
@UseGuards(JwtGuard, PermissionsGuard)
export class DelegationsController {
    constructor(private readonly delegations: DelegationsService) { }

    @Get()
    @RequirePermission('users.delegations.manage')
    @ApiOperation({
        summary: 'List delegations',
        description: [
            'Returns a page of temporary delegations, latest start first. Each delegation includes the delegator and delegate, the delegated `permission_keys`, the delegated `roles` (`id`, `name`), the scope, the period, the `reason` and a `status` computed from the dates at request time: `SCHEDULED`, `ACTIVE`, `EXPIRED` or `REVOKED`.',
            '',
            'Filter by `status`, by `membership_id` (delegations given or received by that member) or with `mine=true` (given or received by you). `search` matches the reason, either party\'s display name or an exact permission key.',
            '',
            '**Visibility.** With `users.delegations.manage` at organization scope you see every delegation; otherwise you only see delegations you gave or received.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DelegationQuerySchema)) query: DelegationQuery) {
        return this.delegations.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('users.delegations.manage')
    @ApiParam({ name: 'id', description: 'ID of the delegation (UUID).' })
    @ApiOperation({
        summary: 'Get a delegation',
        description: 'Returns one delegation with both parties, delegated permissions and roles, scope, period and live `status`. Without organization-wide `users.delegations.manage` you can only read delegations you gave or received; others answer `404` `delegation_not_found`.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.delegations.get(ctx, id);
    }

    @Post()
    @RequirePermission('users.delegations.manage')
    @ApiOperation({
        summary: 'Create a delegation',
        description: [
            'Temporarily hands selected permissions and/or the permissions of selected roles to another member, for example to cover a holiday. The delegate gains them between `starts_at` and `ends_at` (at most one year), within the given scope, and is notified. A delegation can never widen power: the delegator must hold every delegated permission through their own roles and grants (not through other delegations) in a scope that covers the delegation\'s scope.',
            '',
            'You delegate your own access by default. To delegate on behalf of another member, pass `delegator_membership_id`; this needs `users.delegations.manage` at organization scope, and you must also hold the permissions yourself.',
            '',
            'Owner-only permissions and delegation management (`users.members.transfer_ownership`, `organizations.organization.delete`, `organizations.billing.manage`, `users.delegations.manage`) cannot be delegated; when they come from a delegated role they are skipped.',
            '',
            '**Errors.** `400` `delegation_self`, `delegation_ended`, `delegation_too_long`, `membership_not_active`, `unknown_permission`, `permission_not_delegable` or `role_not_delegable` (only published internal roles); `403` `delegation_on_behalf_denied`; `403` `delegation_not_held` with the missing keys in `permissions`; `404` `role_not_found`, `membership_not_found` or `scope_not_found`. Records the `delegation.created` audit event.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(AdminBody(CreateDelegationSchema)) dto: CreateDelegationInput) {
        return this.delegations.create(ctx, dto);
    }

    @Post(':id/revoke')
    @HttpCode(200)
    @RequirePermission('users.delegations.manage')
    @ApiParam({ name: 'id', description: 'ID of the delegation (UUID).' })
    @ApiOperation({
        summary: 'Revoke a delegation',
        description: [
            'Ends a scheduled or active delegation immediately; the delegate loses the delegated access and is notified. The delegator, the delegate (handing it back) or an organization-wide delegation manager can revoke it. An optional `reason` is kept in the audit history.',
            '',
            'Revoking an already revoked delegation returns it unchanged. Answers `403` `delegation_revoke_denied` otherwise. Records the `delegation.revoked` audit event.',
        ].join('\n'),
    })
    revoke(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(AdminBody(RevokeDelegationSchema)) dto: RevokeDelegationInput) {
        return this.delegations.revoke(ctx, id, dto);
    }
}
