import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SsoService } from './sso.service';
import {
    CreateScimTokenInput,
    CreateScimTokenSchema,
    CreateSsoConfigurationInput,
    CreateSsoConfigurationSchema,
    GroupMappingInput,
    GroupMappingSchema,
    UpdateGroupMappingInput,
    UpdateGroupMappingSchema,
    UpdateSsoConfigurationInput,
    UpdateSsoConfigurationSchema,
} from './dto/sso.dto';
import { AdminBody } from '@/shared/pipes/zod-body.pipe';

const KEY = 'organizations.sso.manage';

const ID_PARAM = { name: 'id', description: 'ID of the identity provider (SSO configuration, UUID).' };
const TOKEN_PARAM = { name: 'tokenId', description: 'ID of the SCIM token (UUID). The token value itself is never accepted here.' };
const MAPPING_PARAM = { name: 'mappingId', description: 'ID of the group mapping (UUID).' };

const CHANGE_NOTE = 'Records a `sso.configuration_changed` audit event and publishes the `organizations.sso.configuration_changed` event.';

/** SSO identity providers + group mappings (01 §68–71). Secrets are write-only. Sign-in endpoints: auth/sso. */
@ApiTags('Admin · SSO')
@ApiBearerAuth()
@Controller('sso-configurations')
@UseGuards(JwtGuard, PermissionsGuard)
export class SsoController {
    constructor(private readonly sso: SsoService) { }

    @Get()
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'List identity providers',
        description: [
            'Returns every SAML and OIDC identity provider of the organization, oldest first, in `data`.',
            '',
            'Each provider includes its public settings in `config`, masked hints of stored secrets in `secret_hints`, its group mappings (with the mapped role, team and branch names), `status` (`configured` when every required setting is present, otherwise `incomplete`), `tested` (a test sign-in succeeded with the current settings) and `service_provider`: the values to paste into the identity provider (SAML entity ID, ACS, metadata and logout URLs, or the OIDC redirect URIs, plus the SAML signing certificate).',
            '',
            '`scim` summarises provisioning: the SCIM base URL, active tokens (never the token values), the number of pushed groups and the last sync time. Client secrets and private keys are never returned.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext) {
        return this.sso.findAll(ctx);
    }

    @Get(':id')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Get an identity provider',
        description: 'Returns one identity provider in the same shape as the list: public settings, secret hints, readiness (`status`, `tested`), group mappings, service provider values and SCIM summary. Answers `404` `sso_configuration_not_found` when the provider does not belong to your organization.',
    })
    @ApiParam(ID_PARAM)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.sso.get(ctx, id);
    }

    @Post()
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Add an identity provider',
        description: [
            'Adds a SAML or OIDC identity provider. Set `protocol` and the matching `config`; the protocol cannot be changed later.',
            '',
            '- **SAML:** `idp_entity_id`, `sso_url` and the IdP `certificate` (PEM) are required. A signing key pair for the provider is generated, and its certificate is returned in `service_provider.certificate`.',
            '- **OIDC:** `issuer` and `client_id` are required; send the client secret in `secrets.client_secret`. It is stored encrypted and only a masked hint is ever returned.',
            '',
            'New providers are always created disabled. To turn one on, run a test sign-in and then update it with `enabled: true`. ' + CHANGE_NOTE,
            '',
            'Errors: `400` `validation_failed` for invalid settings; `400` `secret_not_supported` when a client secret is sent for a SAML provider.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(AdminBody(CreateSsoConfigurationSchema)) dto: CreateSsoConfigurationInput) {
        return this.sso.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Update an identity provider',
        description: [
            'Changes the name, auto-provisioning, enabled state, settings or client secret of an identity provider. Only the fields you send change.',
            '',
            '`config` replaces the public settings as a whole and is validated against the provider\'s protocol. Secrets you do not send are kept. Sending new `config` or a new `client_secret` clears the last successful test, so the provider must be tested again before it can be enabled.',
            '',
            '**Enabling and disabling.** `enabled: true` needs complete settings (`409` `sso_incomplete`) and a successful test sign-in with the current settings (`409` `sso_not_tested`). `enabled: false` is refused with `409` `sso_required_by_policy` when the security policy requires SSO and this is the only enabled provider.',
            '',
            'Other errors: `400` `validation_failed` for invalid settings (fields are reported as `config.<field>`), `400` `secret_not_supported` for a client secret on a SAML provider. ' + CHANGE_NOTE,
        ].join('\n'),
    })
    @ApiParam(ID_PARAM)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(AdminBody(UpdateSsoConfigurationSchema)) dto: UpdateSsoConfigurationInput) {
        return this.sso.update(ctx, id, dto);
    }

    @Post(':id/test')
    @HttpCode(200)
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Start a test sign-in',
        description: [
            'Returns a `url` to open in a browser that runs a full sign-in handshake against the identity provider, and `expires_in_seconds` (300) for how long the link is valid.',
            '',
            'A test never signs anyone in and works while the provider is disabled. The result is stored on the provider; a successful test is what allows it to be enabled.',
            '',
            'Errors: `400` `sso_test_requires_user` when called with an API key or service account (a test must run in a person\'s browser); `400` `sso_incomplete` when required settings are missing.',
        ].join('\n'),
    })
    @ApiParam(ID_PARAM)
    test(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.sso.startTest(ctx, id);
    }

    @Delete(':id')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Delete an identity provider',
        description: 'Permanently deletes a disabled identity provider together with its group mappings. Disable the provider first: an enabled one answers `409` `sso_enabled`. ' + CHANGE_NOTE,
    })
    @ApiParam(ID_PARAM)
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.sso.remove(ctx, id);
    }

    @Get(':id/scim-tokens')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'List SCIM tokens',
        description: 'Lists every SCIM bearer token of the identity provider, newest first, including revoked ones (`revoked_at` set) and tokens replaced by rotation (`rotated_from_id`). Each entry shows the name, a short `token_prefix`, expiry and when and from which IP it was last used; the token value is never returned. The response also includes `base_url`, the SCIM 2.0 endpoint to configure in the identity provider.',
    })
    @ApiParam(ID_PARAM)
    scimTokens(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.sso.listScimTokens(ctx, id);
    }

    @Post(':id/scim-tokens')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Create a SCIM token',
        description: [
            'Creates a bearer token for the identity provider\'s SCIM provisioning app. The token (starting with `lqscim_`) is returned once in `token`, together with `base_url`; only a hash is stored, so copy it immediately.',
            '',
            'The token can create, update and deactivate members and groups of this organization through the SCIM 2.0 API. Set `expires_in_days` for an expiry, or omit it for a token that never expires. Records a `sso.configuration_changed` audit event.',
        ].join('\n'),
    })
    @ApiParam(ID_PARAM)
    createScimToken(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(AdminBody(CreateScimTokenSchema)) dto: CreateScimTokenInput) {
        return this.sso.createScimToken(ctx, id, dto);
    }

    @Post(':id/scim-tokens/:tokenId/rotate')
    @HttpCode(200)
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Rotate a SCIM token',
        description: 'Revokes an active SCIM token and creates a replacement with the same name and the same validity period. The new token is returned once in `token`; the old one stops working immediately, so update the identity provider right away. Answers `404` `scim_token_not_found` when the token does not exist or is already revoked. Records a `sso.configuration_changed` audit event.',
    })
    @ApiParam(ID_PARAM)
    @ApiParam(TOKEN_PARAM)
    rotateScimToken(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('tokenId', ParseUUIDPipe) tokenId: string) {
        return this.sso.rotateScimToken(ctx, id, tokenId);
    }

    @Delete(':id/scim-tokens/:tokenId')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Revoke a SCIM token',
        description: 'Revokes a SCIM token immediately; SCIM requests that use it are refused with `401` from then on. The token stays in the list with `revoked_at` set. Answers `404` `scim_token_not_found` when the token does not exist or is already revoked. Records a `sso.configuration_changed` audit event.',
    })
    @ApiParam(ID_PARAM)
    @ApiParam(TOKEN_PARAM)
    revokeScimToken(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('tokenId', ParseUUIDPipe) tokenId: string) {
        return this.sso.revokeScimToken(ctx, id, tokenId);
    }

    @Post(':id/group-mappings')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Add a group mapping',
        description: [
            'Maps a group from the identity provider (`external_group`, matched by name) to a role, team, branch and/or set of modules. Members in that group receive this access when they sign in with SSO or when the group is pushed through SCIM.',
            '',
            'The role must be published, must not be a customer portal role and must not grant permissions you do not hold yourself. Each group can be mapped once per provider.',
            '',
            'Errors: `404` `role_not_found`, `team_not_found` or `branch_not_found`; `400` `role_not_assignable` or `role_not_published`; `403` `privilege_escalation`; `409` `sso_mapping_conflict` when the group is already mapped. ' + CHANGE_NOTE,
        ].join('\n'),
    })
    @ApiParam(ID_PARAM)
    addMapping(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(AdminBody(GroupMappingSchema)) dto: GroupMappingInput) {
        return this.sso.addMapping(ctx, id, dto);
    }

    @Patch(':id/group-mappings/:mappingId')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Update a group mapping',
        description: 'Changes the group name or the role, team, branch or modules a group mapping grants. Only the fields you send change; send `null` to clear a role, team or branch. The same role rules and errors as when adding a mapping apply, plus `404` `sso_mapping_not_found`. ' + CHANGE_NOTE,
    })
    @ApiParam(ID_PARAM)
    @ApiParam(MAPPING_PARAM)
    updateMapping(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('mappingId', ParseUUIDPipe) mappingId: string, @Body(AdminBody(UpdateGroupMappingSchema)) dto: UpdateGroupMappingInput) {
        return this.sso.updateMapping(ctx, id, mappingId, dto);
    }

    @Delete(':id/group-mappings/:mappingId')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Remove a group mapping',
        description: 'Deletes a group mapping, so membership of that identity provider group no longer grants its role, team, branch or modules. Answers `404` `sso_mapping_not_found` when the mapping does not belong to this provider. ' + CHANGE_NOTE,
    })
    @ApiParam(ID_PARAM)
    @ApiParam(MAPPING_PARAM)
    removeMapping(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('mappingId', ParseUUIDPipe) mappingId: string) {
        return this.sso.removeMapping(ctx, id, mappingId);
    }
}
