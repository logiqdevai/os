import { ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, ServiceAccountStatus } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ServiceAccountsService } from './service-accounts.service';
import { CreateServiceAccountSchema, ServiceAccountQuerySchema, ServiceAccountRoleSchema, UpdateServiceAccountSchema } from './dto/service-account.dto';

/** Second key of `@RequirePermission(MANAGE, 'users.roles.assign')`, checked like the REST guard does. */
function requireRolesAssign(ctx: OrgContext) {
    if (!ctx.can('users.roles.assign')) throw new ForbiddenException({ message: 'You need the permission users.roles.assign.', code: 'permission_denied', permissions: ['users.roles.assign'] });
}

/** API keys of a service account (which return a secret) are created in the UI / REST only. */
@Injectable()
export class ServiceAccountsMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly accounts: ServiceAccountsService) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'service_account', permission: 'organizations.service_accounts.manage' };
        const id = z.object({ id: z.string().uuid() });
        this.registry.registerMany([
            { ...base, name: 'organizations_service_accounts_list', description: 'List service accounts with their roles.', input: ServiceAccountQuerySchema, handler: (ctx, a) => this.accounts.findAll(ctx, a) },
            { ...base, name: 'organizations_service_accounts_get', description: 'Get one service account with owner, role assignments, its API keys (prefix, scopes, expiry, last use; never the key) and permission count.', input: id, handler: (ctx, a) => this.accounts.findOne(ctx, a.id) },
            { ...base, name: 'organizations_service_accounts_create', description: 'Create a service account (non-human identity) with an optional role at a scope. It holds no permissions until it has a role; API keys for it are created by a person in the app.', sensitive: true, input: CreateServiceAccountSchema, handler: (ctx, a) => this.accounts.create(ctx, a) },
            { ...base, name: 'organizations_service_accounts_update', description: 'Change the name, purpose, owner or expiry of a service account. Send only the fields to change.', sensitive: true, input: UpdateServiceAccountSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id: accountId, ...dto }) => this.accounts.update(ctx, accountId, dto) },
            { ...base, name: 'organizations_service_accounts_suspend', description: 'Suspend a service account.', sensitive: true, input: id, handler: (ctx, a) => this.accounts.setStatus(ctx, a.id, ServiceAccountStatus.SUSPENDED) },
            { ...base, name: 'organizations_service_accounts_reactivate', description: 'Return a suspended service account to ACTIVE so its API keys work again.', sensitive: true, input: id, handler: (ctx, a) => this.accounts.setStatus(ctx, a.id, ServiceAccountStatus.ACTIVE) },
            { ...base, name: 'organizations_service_accounts_revoke', description: 'Permanently disable a service account and revoke all its active API keys. Cannot be undone.', sensitive: true, input: id, handler: (ctx, a) => this.accounts.setStatus(ctx, a.id, ServiceAccountStatus.REVOKED) },
            {
                ...base,
                resource_type: 'role_assignment',
                name: 'organizations_service_accounts_role_assign',
                description: 'Assign a published role to a service account at a scope, optionally until valid_until. Needs organizations.service_accounts.manage and users.roles.assign.',
                sensitive: true,
                input: ServiceAccountRoleSchema.extend({ id: z.string().uuid().describe('ID of the service account.') }),
                handler: (ctx, { id: accountId, ...dto }) => {
                    requireRolesAssign(ctx);
                    return this.accounts.assignRole(ctx, accountId, dto);
                },
            },
            {
                ...base,
                resource_type: 'role_assignment',
                name: 'organizations_service_accounts_role_unassign',
                description: 'Revoke one role assignment of a service account (ids from organizations_service_accounts_get). Needs organizations.service_accounts.manage and users.roles.assign.',
                sensitive: true,
                input: z.object({ id: z.string().uuid().describe('ID of the service account.'), assignment_id: z.string().uuid() }),
                handler: (ctx, a) => {
                    requireRolesAssign(ctx);
                    return this.accounts.removeRole(ctx, a.id, a.assignment_id);
                },
            },
        ]);
    }
}
