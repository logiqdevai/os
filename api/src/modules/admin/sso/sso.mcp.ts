import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { SsoService } from './sso.service';
import { GroupMappingSchema, UpdateGroupMappingSchema, UpdateSsoConfigurationSchema } from './dto/sso.dto';

/**
 * Read, rename / auto-provisioning, enable/disable, delete, group mappings and SCIM token listing / revocation for
 * agents. Creating an IdP and changing its protocol settings or client secret, the test sign-in (a browser handshake)
 * and creating or rotating SCIM tokens (shown once) stay human tasks in the UI or REST API.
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
            { ...base, name: 'organizations_sso_get', description: 'Get one SSO identity provider: public settings, secret hints, readiness (status, tested), group mappings, service provider values and SCIM summary. Secrets are never returned.', input: z.object({ sso_configuration_id: z.string().uuid() }), handler: (ctx, args) => this.sso.get(ctx, args.sso_configuration_id) },
            {
                ...base,
                name: 'organizations_sso_update',
                description: 'Rename an identity provider or turn auto-provisioning on or off. Protocol settings and the client secret are changed by a person in the app; use organizations_sso_set_enabled to turn sign-in on or off.',
                sensitive: true,
                input: UpdateSsoConfigurationSchema.pick({ name: true, auto_provision: true }).extend({ sso_configuration_id: z.string().uuid() }),
                handler: (ctx, { sso_configuration_id, ...dto }) => this.sso.update(ctx, sso_configuration_id, dto),
            },
            {
                ...base,
                name: 'organizations_sso_delete',
                description: 'Permanently delete a disabled identity provider with its group mappings. Disable it first with organizations_sso_set_enabled.',
                sensitive: true,
                input: z.object({ sso_configuration_id: z.string().uuid() }),
                handler: (ctx, args) => this.sso.remove(ctx, args.sso_configuration_id),
            },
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
                name: 'organizations_sso_group_mappings_update',
                description: 'Change an identity-provider group mapping (group name, role, team, branch, modules). Send only the fields to change.',
                sensitive: true,
                input: UpdateGroupMappingSchema.extend({ sso_configuration_id: z.string().uuid(), mapping_id: z.string().uuid() }),
                handler: (ctx, { sso_configuration_id, mapping_id, ...dto }) => this.sso.updateMapping(ctx, sso_configuration_id, mapping_id, dto),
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
