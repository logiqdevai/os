import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { BaseListQuery, BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { VaultService } from '../services/vault.service';
import { CreateVaultEntryDto, CreateVaultGrantDto, RevealVaultEntryDto, UpdateVaultEntryDto, VaultQuery, VaultQuerySchema } from '../dto/vault.dto';
import { BigIntInterceptor } from '../utils/serialize.utils';

/** Secure credential vault (17 §12). Secrets only leave through `reveal`. */
@ApiTags('Files · Vault')
@ApiBearerAuth()
@Controller('files/vault/entries')
@UseGuards(JwtGuard, PermissionsGuard)
@UseInterceptors(BigIntInterceptor)
export class VaultController {
    constructor(private readonly vault: VaultService) { }

    @Get()
    @RequirePermission('documents.vault.read')
    @ApiOperation({
        summary: 'List vault entries',
        description: [
            'Returns a paginated list of vault entries (credentials, API keys, SSH keys, secure notes), sorted by name. Only metadata is returned, never the secret: use the reveal endpoint for that.',
            '',
            '**Filters.** `scope`, `type`, `company_id`, `project_id`; `expiring=true` for entries already expired or expiring within 30 days; `archived=true` for archived entries instead of live ones. `search` matches name, username and URL.',
            '',
            '**Visibility.** With organization-wide `documents.vault.read` you see every entry. With a narrower scope you see entries of your customers and projects, entries you own, and entries granted to you or your teams; without a scope, only granted entries.',
            '',
            'Each entry includes `secret_hint` (last characters only), `is_expired`, `expiring_soon`, its owner, company and project, and the number of active grants.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(VaultQuerySchema)) query: VaultQuery) {
        return this.vault.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('documents.vault.read')
    @ApiParam({ name: 'id', description: 'ID of the vault entry (UUID).' })
    @ApiOperation({
        summary: 'Get a vault entry',
        description: [
            'Returns the metadata of a vault entry you can see, with its active `grants` (member, team or portal user), `has_secret`, `can_reveal` (whether you may reveal the secret) and `can_manage` (whether you may edit, delete and share it). The secret itself is never included.',
            '',
            'Every call is written to the entry access log as a `VIEW`. `404` `vault_entry_not_found` when the entry does not exist or is not visible to you.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.vault.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('documents.vault.manage')
    @ApiOperation({
        summary: 'Create a vault entry',
        description: [
            'Stores a credential. `secret` is write-only: it is encrypted at rest (AES-256-GCM) and only a short hint (`secret_hint`) is returned. The entry is owned by `owner_membership_id`, or by you when omitted.',
            '',
            'When `scope` is omitted it is derived: `PROJECT` when `project_id` is set, else `CUSTOMER` when `company_id` is set, else `ORGANIZATION`. Logged as `CREATE` in the access log, records an audit event (without the secret) and publishes the `documents.vault.entry_created` event.',
            '',
            '- `400` `vault_company_required` / `vault_project_required` when a `CUSTOMER` or `PROJECT` scope has no matching id.',
            '- `404` `reference_not_found` when the customer, project or owner does not belong to the organization.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateVaultEntryDto) {
        return this.vault.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('documents.vault.read')
    @ApiParam({ name: 'id', description: 'ID of the vault entry (UUID).' })
    @ApiOperation({
        summary: 'Update a vault entry',
        description: [
            'You need `documents.vault.manage` covering the entry (organization-wide, its customer or project, or an entry you own) or an active grant with `can_manage` for you or one of your teams: `403` `vault_manage_denied` otherwise.',
            '',
            'Changes the metadata of a vault entry; omitted fields keep their value. Sending `secret` rotates it: the new value is encrypted, `secret_hint` and `last_rotated_at` are updated. Send `expires_at: null` to clear the expiry.',
            '',
            'Logged as `ROTATE` (with a secret) or `UPDATE` in the access log, records an audit event and publishes `documents.vault.entry_rotated` or `documents.vault.entry_updated`.',
            '',
            'Errors: `404` `vault_entry_not_found`, `404` `reference_not_found`, `400` `vault_company_required` / `vault_project_required`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateVaultEntryDto) {
        return this.vault.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequirePermission('documents.vault.read')
    @ApiParam({ name: 'id', description: 'ID of the vault entry (UUID).' })
    @ApiOperation({
        summary: 'Delete a vault entry',
        description: [
            'You need `documents.vault.manage` covering the entry (organization-wide, its customer or project, or an entry you own) or an active grant with `can_manage` for you or one of your teams: `403` `vault_manage_denied` otherwise.',
            '',
            'Deletes a vault entry. The encrypted secret is wiped immediately, so it cannot be recovered; the entry metadata and its access log are kept for audit.',
            '',
            'Logged as `DELETE`, records an audit event and publishes the `documents.vault.entry_deleted` event. `404` `vault_entry_not_found` when the entry does not exist or is not visible to you.',
        ].join('\n'),
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.vault.remove(ctx, id);
    }

    @Post(':id/reveal')
    @RequirePermission('documents.vault.read')
    @ApiParam({ name: 'id', description: 'ID of the vault entry (UUID).' })
    @ApiOperation({
        summary: 'Reveal a vault secret',
        description: [
            'Decrypts and returns the secret of a vault entry. You need the `documents.vault.reveal` permission, or an active grant with `can_reveal` for you or one of your teams.',
            '',
            'The response holds `secret`, `revealed_at` and `hide_after_seconds` (30): how long a client should keep the value on screen. Every reveal is logged as `REVEAL` with the optional `reason`, increments `reveal_count`, records an audit event and publishes the `documents.vault.revealed` event. A denied attempt is audited too.',
            '',
            '- `403` `permission_denied` when you may not reveal the secret.',
            '- `409` `vault_no_secret` when no secret is stored; `409` `vault_decrypt_failed` when it cannot be decrypted.',
            '- `404` `vault_entry_not_found`.',
        ].join('\n'),
    })
    reveal(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RevealVaultEntryDto) {
        return this.vault.reveal(ctx, id, dto.reason);
    }

    @Post(':id/copy')
    @RequirePermission('documents.vault.read')
    @ApiParam({ name: 'id', description: 'ID of the vault entry (UUID).' })
    @ApiOperation({
        summary: 'Log a copied vault secret',
        description: [
            'Records that a revealed secret was copied to the clipboard, as its own `COPY` action in the access log and the audit trail. Call it from your client right after copying. Returns `{ success: true }`.',
            '',
            'Requires the same right as revealing: `403` `permission_denied` otherwise. `404` `vault_entry_not_found`.',
        ].join('\n'),
    })
    copy(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.vault.copy(ctx, id);
    }

    @Get(':id/access-log')
    @RequirePermission('documents.vault.read')
    @ApiParam({ name: 'id', description: 'ID of the vault entry (UUID).' })
    @ApiOperation({
        summary: 'List vault entry access log',
        description: [
            'You need `documents.vault.manage` covering the entry (organization-wide, its customer or project, or an entry you own) or an active grant with `can_manage` for you or one of your teams: `403` `vault_manage_denied` otherwise.',
            '',
            'Returns a paginated history of everything done with a vault entry, newest first: `VIEW`, `REVEAL`, `COPY`, `CREATE`, `UPDATE`, `ROTATE`, `DELETE`, `GRANT` and `REVOKE`.',
            '',
            'Each row includes the acting user, IP address, user agent and `context` (the access channel, the API key when one was used, and the reason given for a reveal). `404` `vault_entry_not_found` when the entry is not visible to you.',
        ].join('\n'),
    })
    accessLog(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(BaseListQuerySchema)) query: BaseListQuery) {
        return this.vault.accessLog(ctx, id, query);
    }

    @Post(':id/grants')
    @RequirePermission('documents.vault.read')
    @ApiParam({ name: 'id', description: 'ID of the vault entry (UUID).' })
    @ApiOperation({
        summary: 'Grant access to a vault entry',
        description: [
            'You need `documents.vault.manage` covering the entry (organization-wide, its customer or project, or an entry you own) or an active grant with `can_manage` for you or one of your teams: `403` `vault_manage_denied` otherwise.',
            '',
            'Gives a member (`MEMBERSHIP`), a team (`TEAM`) or a Customer Portal user (`PORTAL_USER`) access to the entry. Granted subjects can see the entry; `can_reveal` also lets them reveal the secret, and `can_manage` lets them edit, rotate and delete it, read its access log and manage its grants. A grant can expire at `expires_at`. Granting `can_reveal` needs the right to reveal the secret yourself (`403` `vault_grant_reveal_denied`).',
            '',
            'Granting the same subject again updates the existing grant (and re-activates a revoked one). Portal users must be active portal users of the customer the entry belongs to, and never receive `can_manage`. Logged as `GRANT` and records an audit event.',
            '',
            '- `404` `membership_not_found`, `team_not_found` or `portal_user_not_found` when the subject is not valid.',
            '- `400` `vault_portal_needs_customer` when sharing with a portal user an entry that has no customer.',
        ].join('\n'),
    })
    addGrant(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateVaultGrantDto) {
        return this.vault.addGrant(ctx, id, dto);
    }

    @Get(':id/portal-users')
    @RequirePermission('documents.vault.read')
    @ApiParam({ name: 'id', description: 'ID of the vault entry (UUID).' })
    @ApiOperation({
        summary: 'List portal users for a vault entry',
        description: [
            'You need `documents.vault.manage` covering the entry (organization-wide, its customer or project, or an entry you own) or an active grant with `can_manage` for you or one of your teams: `403` `vault_manage_denied` otherwise.',
            '',
            "Returns the active Customer Portal users of the entry's customer (at most 200), as user summaries: the people you can grant access with subject type `PORTAL_USER`.",
            '',
            'Returns an empty list when the entry has no customer. `404` `vault_entry_not_found` when the entry is not visible to you.',
        ].join('\n'),
    })
    portalUsers(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.vault.portalCandidates(ctx, id);
    }

    @Delete(':id/grants/:grantId')
    @RequirePermission('documents.vault.read')
    @ApiParam({ name: 'grantId', description: 'ID of the grant to revoke (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the vault entry (UUID).' })
    @ApiOperation({
        summary: 'Revoke a vault grant',
        description: [
            'You need `documents.vault.manage` covering the entry (organization-wide, its customer or project, or an entry you own) or an active grant with `can_manage` for you or one of your teams: `403` `vault_manage_denied` otherwise.',
            '',
            'Revokes an active grant on the entry; the subject loses the access it gave straight away. Logged as `REVOKE` and records an audit event. Returns `{ success: true }`.',
            '',
            '`404` `vault_grant_not_found` when the grant does not exist on this entry or is already revoked.',
        ].join('\n'),
    })
    revokeGrant(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('grantId', ParseUUIDPipe) grantId: string) {
        return this.vault.revokeGrant(ctx, id, grantId);
    }
}
