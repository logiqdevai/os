import { z } from 'zod';
import { ModuleKey, SsoProtocol } from 'generated/prisma';

const url = z.string().trim().url('Enter a full URL starting with https://').max(2000);
const AttributeMappingSchema = z
    .object({
        email: z.string().trim().max(200).optional().describe('Name of the attribute (SAML) or claim (OIDC) that holds the email address. When omitted, the common names are tried (for SAML, an email-shaped NameID is used as a last resort).'),
        first_name: z.string().trim().max(200).optional().describe('Name of the attribute or claim that holds the first name.'),
        last_name: z.string().trim().max(200).optional().describe('Name of the attribute or claim that holds the last name.'),
        groups: z.string().trim().max(200).optional().describe('Name of the attribute or claim that lists the user\'s groups, which group mappings are matched against at sign-in. When omitted, the common names are tried.'),
    })
    .strict()
    .describe('Which attributes (SAML) or claims (OIDC) carry the user\'s details. Omit a field to use the common default names.');

/** Public SAML settings (stored in SsoConfiguration.config). The IdP certificate is public, not a secret. */
export const SamlConfigSchema = z
    .object({
        idp_entity_id: z.string().trim().min(1).max(500).describe('Entity ID (issuer) of the identity provider, as shown in its SAML metadata.'),
        sso_url: url.meta({ description: 'Single sign-on URL of the identity provider (HTTP-Redirect binding), where sign-in requests are sent.', example: 'https://idp.example.com/app/sso/saml' }),
        certificate: z.string().trim().max(20000).refine((v) => v.includes('BEGIN CERTIFICATE'), 'Paste the X.509 certificate in PEM format (-----BEGIN CERTIFICATE-----)').describe('X.509 signing certificate of the identity provider in PEM format, including the `-----BEGIN CERTIFICATE-----` line. Used to verify assertions; it is public, not a secret.'),
        /** IdP single logout URL (HTTP-Redirect). Optional: without it sign-out ends only the Logiqdev session. */
        slo_url: url.optional().describe('Single logout URL of the identity provider (HTTP-Redirect). Without it, signing out ends only the Logiqdev OS session.'),
        metadata_url: url.optional().describe('URL of the identity provider\'s SAML metadata, kept for reference.'),
        attribute_mapping: AttributeMappingSchema.optional(),
    })
    .strict()
    .describe('Public SAML settings.');

/** Public OIDC settings. The client secret travels separately in `secrets` and is stored encrypted. */
export const OidcConfigSchema = z
    .object({
        issuer: url.meta({ description: 'Issuer URL of the OpenID Connect provider (the `iss` value in its tokens).', example: 'https://login.example.com' }),
        client_id: z.string().trim().min(1).max(500).describe('Client ID of the application registered at the provider.'),
        discovery_url: url.optional().describe('URL used to discover the provider\'s OpenID configuration. Defaults to the issuer URL.'),
        scopes: z.array(z.string().trim().min(1).max(100)).max(20).optional().meta({ description: 'Extra OAuth scopes to request, up to 20. `openid`, `email` and `profile` are always requested.', example: ['groups'] }),
        attribute_mapping: AttributeMappingSchema.optional(),
    })
    .strict()
    .describe('Public OIDC settings. The client secret goes in `secrets`.');

/** Write-only fields: encrypted with secret-box, never returned (only a hint). */
export const SsoSecretsSchema = z
    .object({ client_secret: z.string().min(1).max(2000).optional().describe('OIDC client secret. Stored encrypted and never returned; only a masked hint appears in `secret_hints`. Not accepted for SAML providers.') })
    .strict()
    .describe('Write-only secrets. Values you omit are kept.');

const common = {
    name: z.string().trim().min(1).max(120).describe('Display name of the identity provider, e.g. "Okta" or "Microsoft Entra ID".'),
    auto_provision: z.boolean().optional().describe('Create a membership the first time someone signs in with this provider without an invitation. Also requires auto-provisioning on the verified domain. Defaults to `false`.'),
    secrets: SsoSecretsSchema.optional(),
};

export const CreateSsoConfigurationSchema = z.discriminatedUnion('protocol', [
    z.object({ protocol: z.literal(SsoProtocol.SAML).describe('`SAML` for SAML 2.0 providers.'), config: SamlConfigSchema, ...common }),
    z.object({ protocol: z.literal(SsoProtocol.OIDC).describe('`OIDC` for OpenID Connect providers.'), config: OidcConfigSchema, ...common }),
]);
export type CreateSsoConfigurationInput = z.infer<typeof CreateSsoConfigurationSchema>;

/** The protocol cannot change; `config` replaces the public settings as a whole (validated against the stored protocol). */
export const UpdateSsoConfigurationSchema = z
    .object({
        name: common.name.optional(),
        auto_provision: z.boolean().optional().describe('Create a membership the first time someone signs in with this provider without an invitation (also requires auto-provisioning on the verified domain).'),
        /** Turn SSO sign-in on or off. Enabling needs complete settings and a successful test sign-in. */
        enabled: z.boolean().optional().describe('Turn sign-in with this provider on or off. Enabling needs complete settings and a successful test sign-in with the current settings.'),
        config: z.record(z.string(), z.unknown()).optional().describe('New public settings, replacing the stored ones as a whole. Validated against the provider\'s protocol (the SAML or OIDC settings object). Changing them clears the last test.'),
        secrets: SsoSecretsSchema.optional(),
    })
    .strict();
export type UpdateSsoConfigurationInput = z.infer<typeof UpdateSsoConfigurationSchema>;

export const GroupMappingSchema = z
    .object({
        external_group: z.string().trim().min(1).max(200).describe('Group name exactly as the identity provider sends it at sign-in or pushes it through SCIM (matched case-insensitively at sign-in).'),
        role_id: z.string().uuid().nullable().optional().describe('Role granted to members of the group. Must be published and not a customer portal role.'),
        team_id: z.string().uuid().nullable().optional().describe('Team members of the group join.'),
        branch_id: z.string().uuid().nullable().optional().describe('Branch members of the group are assigned to.'),
        modules: z.array(z.nativeEnum(ModuleKey)).max(40).optional().describe('Modules (apps) members of the group get access to.'),
    })
    .strict();
export type GroupMappingInput = z.infer<typeof GroupMappingSchema>;
export const UpdateGroupMappingSchema = GroupMappingSchema.partial();
export type UpdateGroupMappingInput = z.infer<typeof UpdateGroupMappingSchema>;

/** SCIM bearer token: a name for admins and an optional expiry. The token itself is generated and shown once. */
export const CreateScimTokenSchema = z
    .object({
        name: z.string().trim().min(1).max(120).describe('Label to recognise the token, e.g. "Okta provisioning".'),
        expires_in_days: z.number().int().min(1).max(3650).nullable().optional().meta({ description: 'Days until the token expires (1–3650). Omit or send `null` for a token that never expires.', example: 365 }),
    })
    .strict();
export type CreateScimTokenInput = z.infer<typeof CreateScimTokenSchema>;
