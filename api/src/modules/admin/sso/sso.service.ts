import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ModuleKey, Prisma, SsoConfiguration, SsoProtocol } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { encryptJson, encryptSecret, secretHint } from '@/shared/utils/crypto/secret-box.utils';
import { sha256 } from '@/shared/utils/crypto/hash.utils';
import { generateSpCertificate } from '../../auth/sso/sp-certificate';
import { AdminAccessService } from '../shared/admin-access.service';
import {
    CreateScimTokenInput,
    CreateSsoConfigurationInput,
    GroupMappingInput,
    OidcConfigSchema,
    SamlConfigSchema,
    UpdateGroupMappingInput,
    UpdateSsoConfigurationInput,
} from './dto/sso.dto';
import {
    publicSsoSettings,
    readSsoSecrets,
    scimBaseUrl,
    SECRET_CIPHERTEXT,
    SECRET_HINTS,
    serviceProviderInfo,
    SSO_TEST_PURPOSE,
    SSO_TEST_TTL_SECONDS,
    StoredSsoConfig as StoredConfig,
} from './sso-config.utils';
import { isUniqueViolation } from '@/core/databases/prisma/prisma-errors.utils';
import { apiBaseUrl } from '@/shared/config/app-urls';

const MAPPING_INCLUDE = {
    role: { select: { id: true, name: true } },
    team: { select: { id: true, name: true } },
    branch: { select: { id: true, name: true } },
} as const;

/** Token columns admins see (never the hash). */
const SCIM_TOKEN_SELECT = { id: true, name: true, token_prefix: true, created_at: true, created_by_membership_id: true, last_used_at: true, last_used_ip: true, expires_at: true, revoked_at: true, rotated_from_id: true } as const;

const PROVIDER_INCLUDE = {
    group_mappings: { include: MAPPING_INCLUDE, orderBy: { external_group: 'asc' } },
    scim_tokens: { where: { revoked_at: null }, select: SCIM_TOKEN_SELECT, orderBy: { created_at: 'asc' } },
    _count: { select: { scim_groups: true } },
} satisfies Prisma.SsoConfigurationInclude;

/** SCIM bearer tokens start with this prefix so secret scanners and admins recognize them. */
const SCIM_TOKEN_PREFIX = 'lqscim_';

/**
 * SSO identity providers and group mappings (01 §68–71, mockup 01-admin `sso`). The sign-in handshake itself lives in
 * auth/sso (SsoSignInService). A provider can be enabled only after its settings are complete and a test sign-in
 * succeeded; changing the IdP settings clears the test so it must be run again. Disabling the last enabled provider is
 * refused while the security policy requires SSO (no lock-out).
 * Secrets (OIDC client secret) are encrypted with secret-box inside `config` and never returned.
 */
@Injectable()
export class SsoService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly access: AdminAccessService,
        private readonly jwt: JwtService,
        private readonly config: ConfigService,
    ) { }

    async findAll(ctx: OrgContext) {
        const rows = await this.prisma.ssoConfiguration.findMany({
            where: { organization_id: ctx.organization_id },
            orderBy: { created_at: 'asc' },
            include: PROVIDER_INCLUDE,
        });
        return { data: rows.map((r) => this.present(ctx, r)) };
    }

    async findOne(ctx: OrgContext, id: string) {
        const row = await this.prisma.ssoConfiguration.findFirst({
            where: { id, organization_id: ctx.organization_id },
            include: PROVIDER_INCLUDE,
        });
        if (!row) throw new NotFoundException({ message: 'Identity provider not found', code: 'sso_configuration_not_found' });
        return row;
    }

    async get(ctx: OrgContext, id: string) {
        return this.present(ctx, await this.findOne(ctx, id));
    }

    async create(ctx: OrgContext, dto: CreateSsoConfigurationInput) {
        const config: StoredConfig = { ...dto.config, ...this.sealSecrets(dto.protocol, dto.secrets, undefined) };
        const row = await this.prisma.ssoConfiguration.create({
            data: {
                organization_id: ctx.organization_id,
                name: dto.name,
                protocol: dto.protocol,
                auto_provision: dto.auto_provision ?? false,
                enabled: false,
                config: config as Prisma.InputJsonValue,
                ...(dto.protocol === SsoProtocol.SAML && this.spKeyPair(ctx)),
            },
            include: PROVIDER_INCLUDE,
        });
        await this.recordChange(ctx, row.id, 'created', { name: row.name, protocol: row.protocol, fields: Object.keys(dto.config), write_only_set: Object.keys(dto.secrets ?? {}) });
        return this.present(ctx, row);
    }

    async update(ctx: OrgContext, id: string, dto: UpdateSsoConfigurationInput) {
        const before = await this.findOne(ctx, id);
        const stored = (before.config ?? {}) as StoredConfig;
        let publicConfig = this.publicPart(stored);
        if (dto.config) {
            const schema = before.protocol === SsoProtocol.SAML ? SamlConfigSchema : OidcConfigSchema;
            const parsed = schema.safeParse(dto.config);
            if (!parsed.success) {
                throw new BadRequestException({ message: parsed.error.issues[0]?.message ?? 'Invalid settings', code: 'validation_failed', errors: parsed.error.issues.map((e) => ({ field: `config.${e.path.join('.')}`, message: e.message })) });
            }
            publicConfig = parsed.data as Record<string, unknown>;
        }
        const config: StoredConfig = { ...publicConfig, ...this.sealSecrets(before.protocol, dto.secrets, stored) };
        // New IdP settings or a new secret: the last test no longer proves anything, so it must be run again.
        const settingsChanged = !!dto.config || !!dto.secrets?.client_secret;
        if (dto.enabled !== undefined && dto.enabled !== before.enabled) {
            if (dto.enabled) this.assertCanEnable(before, settingsChanged ? null : before.tested_at, config);
            else await this.assertCanDisable(ctx, before.id);
        }
        const row = await this.prisma.ssoConfiguration.update({
            where: { id },
            data: {
                name: dto.name,
                auto_provision: dto.auto_provision,
                enabled: dto.enabled,
                config: config as Prisma.InputJsonValue,
                ...(settingsChanged && { tested_at: null }),
                ...(before.protocol === SsoProtocol.SAML && !before.sp_certificate && this.spKeyPair(ctx)),
            },
            include: PROVIDER_INCLUDE,
        });
        await this.recordChange(ctx, id, 'updated', {
            fields: [...Object.keys(dto).filter((k) => k !== 'secrets' && k !== 'config'), ...(dto.config ? Object.keys(dto.config).map((k) => `config.${k}`) : [])],
            write_only_rotated: Object.keys(dto.secrets ?? {}),
            ...(dto.enabled !== undefined && dto.enabled !== before.enabled && { enabled: dto.enabled }),
            ...(settingsChanged && before.tested_at && { test_cleared: true }),
        });
        return this.present(ctx, row);
    }

    /**
     * Start a test sign-in (01 §69): returns the API URL the admin's browser opens. The short-lived token names the
     * provider, the organization and the admin; the handshake result is stored on the provider (`last_test`) and the
     * browser returns to /admin/sso. A test never signs anyone in and works while the provider is disabled.
     */
    async startTest(ctx: OrgContext, id: string) {
        if (!ctx.user_id) throw new BadRequestException({ message: 'A test sign-in runs in a person’s browser, not with an API key', code: 'sso_test_requires_user' });
        const row = await this.findOne(ctx, id);
        if (this.status(row) !== 'configured') {
            throw new BadRequestException({ message: 'Fill in every required setting before testing', code: 'sso_incomplete' });
        }
        const token = await this.jwt.signAsync(
            { purpose: SSO_TEST_PURPOSE, cfg: row.id, org: ctx.organization_id, sub: ctx.user_id },
            { secret: this.config.get<string>('JWT_SECRET'), expiresIn: SSO_TEST_TTL_SECONDS },
        );
        return { url: `${this.apiUrl()}/auth/sso/start?test=${encodeURIComponent(token)}`, expires_in_seconds: SSO_TEST_TTL_SECONDS };
    }

    async remove(ctx: OrgContext, id: string) {
        const row = await this.findOne(ctx, id);
        if (row.enabled) throw new ConflictException({ message: 'Disable the identity provider before deleting it', code: 'sso_enabled' });
        await this.prisma.ssoConfiguration.delete({ where: { id } });
        await this.recordChange(ctx, id, 'deleted', { name: row.name, protocol: row.protocol });
        return { success: true };
    }

    // ---------------------------------------------------------------------------------------------
    // SCIM tokens (01 §68)
    // ---------------------------------------------------------------------------------------------

    async listScimTokens(ctx: OrgContext, configId: string) {
        await this.findOne(ctx, configId);
        const data = await this.prisma.scimToken.findMany({ where: { sso_configuration_id: configId, organization_id: ctx.organization_id }, select: SCIM_TOKEN_SELECT, orderBy: { created_at: 'desc' } });
        return { data, base_url: scimBaseUrl(this.apiUrl()) };
    }

    /** New bearer token for the identity provider's provisioning app. Returned once (`token`); only its hash is stored. */
    async createScimToken(ctx: OrgContext, configId: string, dto: CreateScimTokenInput, rotatedFromId: string | null = null) {
        await this.findOne(ctx, configId);
        const token = `${SCIM_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
        const row = await this.prisma.scimToken.create({
            data: {
                organization_id: ctx.organization_id,
                sso_configuration_id: configId,
                name: dto.name,
                token_prefix: token.slice(0, SCIM_TOKEN_PREFIX.length + 6),
                token_hash: sha256(token),
                created_by_membership_id: ctx.membership_id,
                expires_at: dto.expires_in_days ? new Date(Date.now() + dto.expires_in_days * 86400_000) : null,
                rotated_from_id: rotatedFromId,
            },
            select: SCIM_TOKEN_SELECT,
        });
        await this.recordChange(ctx, configId, rotatedFromId ? 'scim_token_rotated' : 'scim_token_created', { scim_token_id: row.id, name: row.name, token_prefix: row.token_prefix, expires_at: row.expires_at, ...(rotatedFromId && { rotated_from_id: rotatedFromId }) });
        return { ...row, token, base_url: scimBaseUrl(this.apiUrl()) };
    }

    /** Rotation: a new token with the same name and expiry period; the old one stops working at once. */
    async rotateScimToken(ctx: OrgContext, configId: string, tokenId: string) {
        const old = await this.activeScimToken(ctx, configId, tokenId);
        const days = old.expires_at ? Math.max(1, Math.round((old.expires_at.getTime() - old.created_at.getTime()) / 86400_000)) : null;
        await this.prisma.scimToken.update({ where: { id: old.id }, data: { revoked_at: new Date() } });
        return this.createScimToken(ctx, configId, { name: old.name, expires_in_days: days }, old.id);
    }

    async revokeScimToken(ctx: OrgContext, configId: string, tokenId: string) {
        const token = await this.activeScimToken(ctx, configId, tokenId);
        await this.prisma.scimToken.update({ where: { id: token.id }, data: { revoked_at: new Date() } });
        await this.recordChange(ctx, configId, 'scim_token_revoked', { scim_token_id: token.id, name: token.name, token_prefix: token.token_prefix });
        return { success: true };
    }

    private async activeScimToken(ctx: OrgContext, configId: string, tokenId: string) {
        await this.findOne(ctx, configId);
        const token = await this.prisma.scimToken.findFirst({ where: { id: tokenId, sso_configuration_id: configId, organization_id: ctx.organization_id, revoked_at: null } });
        if (!token) throw new NotFoundException({ message: 'SCIM token not found or already revoked', code: 'scim_token_not_found' });
        return token;
    }

    // ---------------------------------------------------------------------------------------------
    // Group mappings (01 §71)
    // ---------------------------------------------------------------------------------------------

    async addMapping(ctx: OrgContext, configId: string, dto: GroupMappingInput) {
        await this.findOne(ctx, configId);
        await this.assertMappingRefs(ctx, dto);
        try {
            const row = await this.prisma.ssoGroupMapping.create({
                data: { sso_configuration_id: configId, external_group: dto.external_group, role_id: dto.role_id ?? null, team_id: dto.team_id ?? null, branch_id: dto.branch_id ?? null, modules: dto.modules ?? [] },
                include: MAPPING_INCLUDE,
            });
            await this.recordChange(ctx, configId, 'mapping_added', { mapping_id: row.id, ...dto });
            return row;
        } catch (error) {
            this.rethrowUnique(error);
        }
    }

    async updateMapping(ctx: OrgContext, configId: string, mappingId: string, dto: UpdateGroupMappingInput) {
        await this.findOne(ctx, configId);
        const existing = await this.prisma.ssoGroupMapping.findFirst({ where: { id: mappingId, sso_configuration_id: configId } });
        if (!existing) throw new NotFoundException({ message: 'Mapping not found', code: 'sso_mapping_not_found' });
        await this.assertMappingRefs(ctx, dto);
        try {
            const row = await this.prisma.ssoGroupMapping.update({ where: { id: mappingId }, data: dto, include: MAPPING_INCLUDE });
            await this.recordChange(ctx, configId, 'mapping_updated', { mapping_id: mappingId, ...dto });
            return row;
        } catch (error) {
            this.rethrowUnique(error);
        }
    }

    async removeMapping(ctx: OrgContext, configId: string, mappingId: string) {
        await this.findOne(ctx, configId);
        const res = await this.prisma.ssoGroupMapping.deleteMany({ where: { id: mappingId, sso_configuration_id: configId } });
        if (!res.count) throw new NotFoundException({ message: 'Mapping not found', code: 'sso_mapping_not_found' });
        await this.recordChange(ctx, configId, 'mapping_removed', { mapping_id: mappingId });
        return { success: true };
    }

    // ---------------------------------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------------------------------

    /** Mapped roles follow the assignment rules (published, not a portal role, not wider than the caller — 01 §63). */
    private async assertMappingRefs(ctx: OrgContext, dto: UpdateGroupMappingInput) {
        if (dto.role_id) await this.access.assertAssignableRole(ctx, dto.role_id);
        if (dto.team_id && !(await this.prisma.team.findFirst({ where: { id: dto.team_id, organization_id: ctx.organization_id }, select: { id: true } }))) {
            throw new NotFoundException({ message: 'Team not found', code: 'team_not_found' });
        }
        if (dto.branch_id && !(await this.prisma.branch.findFirst({ where: { id: dto.branch_id, organization_id: ctx.organization_id }, select: { id: true } }))) {
            throw new NotFoundException({ message: 'Branch not found', code: 'branch_not_found' });
        }
    }

    private publicPart(stored: StoredConfig): Record<string, unknown> {
        return publicSsoSettings(stored);
    }

    private apiUrl() {
        return apiBaseUrl(this.config);
    }

    /** configured = every required setting is present (and the OIDC client secret is stored). */
    private status(row: SsoConfiguration): 'configured' | 'incomplete' {
        const stored = (row.config ?? {}) as StoredConfig;
        const schema = row.protocol === SsoProtocol.SAML ? SamlConfigSchema : OidcConfigSchema;
        const hints = stored[SECRET_HINTS] ?? {};
        return schema.safeParse(this.publicPart(stored)).success && (row.protocol !== SsoProtocol.OIDC || !!hints.client_secret) ? 'configured' : 'incomplete';
    }

    private assertCanEnable(row: SsoConfiguration, testedAt: Date | null, config: StoredConfig) {
        if (this.status({ ...row, config: config as Prisma.JsonValue }) !== 'configured') {
            throw new ConflictException({ message: 'Fill in every required setting before enabling the provider', code: 'sso_incomplete' });
        }
        if (!testedAt) throw new ConflictException({ message: 'Run a successful test sign-in before enabling the provider', code: 'sso_not_tested' });
    }

    /** The last enabled provider cannot be switched off while the security policy requires SSO (01 §73). */
    private async assertCanDisable(ctx: OrgContext, id: string) {
        const [policy, otherEnabled] = await Promise.all([
            this.prisma.organizationSecurityPolicy.findUnique({ where: { organization_id: ctx.organization_id }, select: { sso_required: true } }),
            this.prisma.ssoConfiguration.count({ where: { organization_id: ctx.organization_id, enabled: true, id: { not: id } } }),
        ]);
        if (policy?.sso_required && !otherEnabled) {
            throw new ConflictException({ message: 'SSO is required and this is your only enabled provider. Turn off “Require SSO” first.', code: 'sso_required_by_policy' });
        }
    }

    /** Merge new write-only values into the encrypted blob; untouched secrets are kept. OIDC only has a client secret. */
    private sealSecrets(protocol: SsoProtocol, incoming: { client_secret?: string } | undefined, stored: StoredConfig | undefined): Partial<StoredConfig> {
        const current: Record<string, string> = stored ? readSsoSecrets(stored) : {};
        const next = { ...current };
        if (incoming?.client_secret) {
            if (protocol !== SsoProtocol.OIDC) throw new BadRequestException({ message: 'SAML providers do not use a client secret', code: 'secret_not_supported' });
            next.client_secret = incoming.client_secret;
        }
        if (!Object.keys(next).length) return {};
        return { [SECRET_CIPHERTEXT]: encryptJson(next), [SECRET_HINTS]: Object.fromEntries(Object.entries(next).map(([k, v]) => [k, secretHint(v)])) };
    }

    /** SAML: the provider's own signing key pair (01 §69 single logout); the private key is stored encrypted. */
    private spKeyPair(ctx: OrgContext) {
        const pair = generateSpCertificate(`Logiqdev OS SSO ${ctx.organization_id.slice(0, 8)}`);
        return { sp_certificate: pair.certificate, sp_private_key_encrypted: encryptSecret(pair.private_key) };
    }

    /**
     * API shape: public settings, secret hints, readiness, SCIM tokens (never hashes). `config.secrets_ciphertext` and the
     * SP private key never leave the service.
     */
    private present(_ctx: OrgContext, row: SsoConfiguration & { group_mappings?: unknown[]; scim_tokens?: unknown[]; _count?: { scim_groups: number } }) {
        const stored = (row.config ?? {}) as StoredConfig;
        const { sp_private_key_encrypted: _key, sp_certificate, scim_tokens, _count, scim_last_synced_at, ...rest } = row;
        return {
            ...rest,
            config: this.publicPart(stored),
            secret_hints: stored[SECRET_HINTS] ?? {},
            status: this.status(row),
            /** A test sign-in succeeded with the current settings (required before enabling). */
            tested: !!row.tested_at,
            /** Values to paste into the identity provider (built from API_URL), plus the SAML SP signing certificate. */
            service_provider: { ...serviceProviderInfo(this.apiUrl(), row.id, row.protocol), certificate: sp_certificate ?? null },
            /** SCIM 2.0 provisioning (01 §68): active tokens, pushed groups, last sync. */
            scim: { base_url: scimBaseUrl(this.apiUrl()), tokens: scim_tokens ?? [], groups: _count?.scim_groups ?? 0, last_synced_at: scim_last_synced_at },
        };
    }

    private async recordChange(ctx: OrgContext, id: string, action: string, metadata: Record<string, unknown>) {
        await this.audit.record(ctx, 'sso.configuration_changed', { resource_type: 'sso_configuration', resource_id: id, metadata: { action, ...metadata } });
        this.events.publish(ctx, { event_key: 'organizations.sso.configuration_changed', module: ModuleKey.ADMINISTRATION, entity_kind: 'sso_configuration', entity_id: id, payload: { action } });
    }

    private rethrowUnique(error: unknown): never {
        if (isUniqueViolation(error)) {
            throw new ConflictException({ message: 'This group is already mapped', code: 'sso_mapping_conflict' });
        }
        throw error;
    }
}
