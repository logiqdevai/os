import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ModuleKey, Prisma, SsoConfiguration, SsoProtocol } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { encryptJson, secretHint } from '@/shared/utils/crypto/secret-box.utils';
import { AdminAccessService } from '../shared/admin-access.service';
import {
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
    SECRET_CIPHERTEXT,
    SECRET_HINTS,
    serviceProviderInfo,
    SSO_TEST_PURPOSE,
    SSO_TEST_TTL_SECONDS,
    StoredSsoConfig as StoredConfig,
} from './sso-config.utils';

const MAPPING_INCLUDE = {
    role: { select: { id: true, name: true } },
    team: { select: { id: true, name: true } },
    branch: { select: { id: true, name: true } },
} as const;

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
            include: { group_mappings: { include: MAPPING_INCLUDE, orderBy: { external_group: 'asc' } } },
        });
        return { data: rows.map((r) => this.present(ctx, r)) };
    }

    async findOne(ctx: OrgContext, id: string) {
        const row = await this.prisma.ssoConfiguration.findFirst({
            where: { id, organization_id: ctx.organization_id },
            include: { group_mappings: { include: MAPPING_INCLUDE, orderBy: { external_group: 'asc' } } },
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
            data: { organization_id: ctx.organization_id, name: dto.name, protocol: dto.protocol, auto_provision: dto.auto_provision ?? false, enabled: false, config: config as Prisma.InputJsonValue },
            include: { group_mappings: { include: MAPPING_INCLUDE } },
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
            },
            include: { group_mappings: { include: MAPPING_INCLUDE, orderBy: { external_group: 'asc' } } },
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
        return (this.config.get<string>('API_URL') ?? 'http://localhost:3000').replace(/\/+$/, '');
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

    /** API shape: public settings, secret hints, readiness. `config.secrets_ciphertext` never leaves the service. */
    private present(_ctx: OrgContext, row: SsoConfiguration & { group_mappings?: unknown[] }) {
        const stored = (row.config ?? {}) as StoredConfig;
        const { scim_token_hash: _scim, ...rest } = row;
        return {
            ...rest,
            config: this.publicPart(stored),
            secret_hints: stored[SECRET_HINTS] ?? {},
            status: this.status(row),
            /** A test sign-in succeeded with the current settings (required before enabling). */
            tested: !!row.tested_at,
            /** Values to paste into the identity provider (built from API_URL). */
            service_provider: serviceProviderInfo(this.apiUrl(), row.id, row.protocol),
        };
    }

    private async recordChange(ctx: OrgContext, id: string, action: string, metadata: Record<string, unknown>) {
        await this.audit.record(ctx, 'sso.configuration_changed', { resource_type: 'sso_configuration', resource_id: id, metadata: { action, ...metadata } });
        this.events.publish(ctx, { event_key: 'organizations.sso.configuration_changed', module: ModuleKey.ADMINISTRATION, entity_kind: 'sso_configuration', entity_id: id, payload: { action } });
    }

    private rethrowUnique(error: unknown): never {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            throw new ConflictException({ message: 'This group is already mapped', code: 'sso_mapping_conflict' });
        }
        throw error;
    }
}
