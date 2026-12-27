import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { SsoService } from './sso.service';
import { GroupMappingSchema } from './dto/sso.dto';

/**
 * Read, enable/disable, group mappings and SCIM token listing / revocation for agents. Creating / editing an IdP
 * (secrets), the test sign-in (a browser handshake) and creating or rotating SCIM tokens (shown once) stay human tasks in
 * the UI or REST API.
 */
@Injectable()
export class SsoMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly sso: SsoService,
    ) { }

    onModuleInit() {
        const base = { permission: 'organizations.sso.manage', module: ModuleKey.ADMINISTRATION, resource_type: 'sso_configuration' } as const;
        this.registry.registerMany([
            { ...base, name: 'organizations_sso_list', description: 'List SSO identity providers (SAML / OIDC public settings, status, group mappings, single-logout and SCIM endpoints, active SCIM tokens by name and prefix). Secrets are never returned.', input: z.object({}), handler: (ctx) => this.sso.findAll(ctx) },
            {
                ...base,
                name: 'organizations_sso_scim_tokens_list',
                resource_type: 'scim_token',
                description: 'List the SCIM provisioning tokens of an identity provider: name, prefix, created, last used, expiry, revoked. The token itself is never returned.',
                input: z.object({ sso_configuration_id: z.string().uuid() }),
                handler: (ctx, args) => this.sso.listScimTokens(ctx, args.sso_configuration_id),
            },
            {
                ...base,
                name: 'organizations_sso_scim_tokens_revoke',
                resource_type: 'scim_token',
                description: 'Revoke a SCIM provisioning token: the identity provider can no longer create, update or deactivate members with it.',
                sensitive: true,
                input: z.object({ sso_configuration_id: z.string().uuid(), scim_token_id: z.string().uuid() }),
                handler: (ctx, args) => this.sso.revokeScimToken(ctx, args.sso_configuration_id, args.scim_token_id),
            },
            {
                ...base,
                name: 'organizations_sso_set_enabled',
                description: 'Turn SSO sign-in on or off for an identity provider. Enabling needs complete settings and a successful test sign-in (run by a person in the browser); the last enabled provider cannot be turned off while the organization requires SSO.',
                sensitive: true,
                input: z.object({ sso_configuration_id: z.string().uuid(), enabled: z.boolean() }),
                handler: (ctx, args) => this.sso.update(ctx, args.sso_configuration_id, { enabled: args.enabled }),
            },
            {
                ...base,
                name: 'organizations_sso_group_mappings_create',
                description: 'Map an identity-provider group to a role, team, branch and modules.',
                sensitive: true,
                input: GroupMappingSchema.extend({ sso_configuration_id: z.string().uuid() }),
                handler: (ctx, { sso_configuration_id, ...dto }) => this.sso.addMapping(ctx, sso_configuration_id, dto),
            },
            {
                ...base,
                name: 'organizations_sso_group_mappings_delete',
                description: 'Remove an identity-provider group mapping.',
                sensitive: true,
                input: z.object({ sso_configuration_id: z.string().uuid(), mapping_id: z.string().uuid() }),
                handler: (ctx, args) => this.sso.removeMapping(ctx, args.sso_configuration_id, args.mapping_id),
            },
        ]);
    }
}
