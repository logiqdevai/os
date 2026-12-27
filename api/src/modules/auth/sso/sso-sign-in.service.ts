import { BadRequestException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { Prisma, SsoConfiguration, SsoProtocol } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RedisService } from '@/core/databases/redis/redis.service';
import { AuditService } from '@/shared/audit/audit.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { sha256 } from '@/shared/authorization/credentials.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { decryptSecret, encryptSecret } from '@/shared/utils/crypto/secret-box.utils';
import { OidcConfigSchema, SamlConfigSchema } from '../../admin/sso/dto/sso.dto';
import { OidcSettings, publicSsoSettings, readSsoSecrets, SamlSettings, serviceProviderInfo, SSO_TEST_PURPOSE, StoredSsoConfig } from '../../admin/sso/sso-config.utils';
import { AuthRateLimitService } from '../mfa/auth-rate-limit.service';
import { ClientMeta, EmailAuthService } from '../services/email.service';
import { emailDomain } from './sso-enforcement.service';
import { oidcCallback, oidcStart, samlCallback, samlMetadata, samlStart, SIGN_IN_TTL_SECONDS, SsoIdentity, SsoProtocolError } from './sso-protocols';

/** HttpOnly cookie on the API host that ties the IdP response to the browser that started the sign-in. */
export const SSO_STATE_COOKIE = 'lq_sso_state';
const EXCHANGE_PURPOSE = 'sso_exchange';
const EXCHANGE_TTL_SECONDS = 120;

type Mode = 'login' | 'test';

/** Encrypted (secret-box) content of the state cookie. Holds PKCE verifier / nonce / SAML request id; never sent to the IdP. */
interface SignInState {
    state: string;
    cfg: string;
    org: string;
    mode: Mode;
    exp: number;
    next?: string | null;
    nonce?: string;
    verifier?: string;
    request_id?: string;
    /** Test mode: the admin who started it. */
    uid?: string | null;
}

export interface SsoRedirect {
    /** Where the browser goes next. */
    location: string;
    /** Encrypted state cookie to set (start) — `null` clears it (callback). */
    cookie?: string | null;
}

/** A sign-in that cannot continue: shown on the sign-in page by its code (messages are plain words, no secrets). */
class SsoSignInError extends Error {
    constructor(
        readonly code: string,
        message: string,
    ) {
        super(message);
    }
}

const safeNext = (next: unknown) => (typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next.slice(0, 500) : null);

/**
 * SSO sign-in (01 §6, §69–71, §73): discovery by email domain, the SAML / OIDC handshake (sso-protocols.ts), test
 * sign-ins for admins, just-in-time provisioning, invitation acceptance, group → role / team / branch / module mapping,
 * then the platform's normal session through EmailAuthService (same session, MFA and policy rules as a password
 * sign-in). Security notes:
 * - the identity provider is trusted only for email addresses on a VERIFIED domain of its own organization, so an IdP can
 *   never sign in someone from another company or take over an account outside its domains;
 * - state (+ PKCE verifier, nonce, SAML request ID) lives in an encrypted HttpOnly cookie bound to the browser and is
 *   single use; the app receives a 2-minute single-use exchange token in the URL fragment, never a session token;
 * - tokens, assertions and secrets are never logged, audited or returned.
 */
@Injectable()
export class SsoSignInService {
    private readonly logger = new Logger(SsoSignInService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly jwt: JwtService,
        private readonly config: ConfigService,
        private readonly redis: RedisService,
        private readonly audit: AuditService,
        private readonly authorization: AuthorizationService,
        private readonly rateLimit: AuthRateLimitService,
        private readonly auth: EmailAuthService,
    ) { }

    // ---------------------------------------------------------------------------------------------
    // Discovery and start
    // ---------------------------------------------------------------------------------------------

    /** "Sign in with SSO": the email's verified domain → its organization's enabled identity provider. */
    async discover(email: string, next: string | null, meta: ClientMeta) {
        await this.rateLimit.consume(`sso-discover:${meta.ip_address ?? 'unknown'}`, 30, 300);
        const domain = emailDomain(email);
        const provider = domain
            ? await this.prisma.ssoConfiguration.findFirst({
                where: { enabled: true, organization: { domains: { some: { domain, status: 'VERIFIED' } } } },
                orderBy: { created_at: 'asc' },
                select: { id: true, organization: { select: { display_name: true } } },
            })
            : null;
        if (!provider) return { sso: false as const };
        const params = new URLSearchParams({ config: provider.id, login_hint: email.trim().toLowerCase() });
        const nextPath = safeNext(next);
        if (nextPath) params.set('next', nextPath);
        return { sso: true as const, organization_name: provider.organization.display_name, start_url: `${this.apiUrl()}/auth/sso/start?${params}` };
    }

    /** GET /auth/sso/start — sign-in (`config`) or admin test (`test` token): set the state cookie and go to the IdP. */
    async start(query: { config?: string; test?: string; next?: string; login_hint?: string }, meta: ClientMeta): Promise<SsoRedirect> {
        await this.rateLimit.consume(`sso-start:${meta.ip_address ?? 'unknown'}`, 60, 300);
        let mode: Mode = 'login';
        let cfg: SsoConfiguration | null = null;
        let uid: string | null = null;
        try {
            if (query.test) {
                const payload = await this.verifyJwt<{ purpose?: string; cfg?: string; org?: string; sub?: string }>(query.test);
                if (payload?.purpose !== SSO_TEST_PURPOSE || !payload.cfg || !payload.org) throw new SsoSignInError('sso_test_expired', 'The test link expired. Start the test again.');
                mode = 'test';
                uid = payload.sub ?? null;
                cfg = await this.prisma.ssoConfiguration.findFirst({ where: { id: payload.cfg, organization_id: payload.org } });
            } else {
                cfg = query.config && isUuid(query.config) ? await this.prisma.ssoConfiguration.findFirst({ where: { id: query.config, enabled: true } }) : null;
            }
            if (!cfg) throw new SsoSignInError('sso_not_available', 'Single sign-on is not available for this organization.');

            const state = randomBytes(32).toString('base64url');
            const base: SignInState = { state, cfg: cfg.id, org: cfg.organization_id, mode, exp: Date.now() + SIGN_IN_TTL_SECONDS * 1000, next: safeNext(query.next), uid };
            const hint = typeof query.login_hint === 'string' && query.login_hint.length < 320 ? query.login_hint : null;
            if (cfg.protocol === SsoProtocol.OIDC) {
                const { settings, secret } = this.oidcSettings(cfg);
                const started = await oidcStart(settings, secret, this.sp(cfg).redirect_uri, state, hint);
                return { location: started.url, cookie: this.seal({ ...base, nonce: started.nonce, verifier: started.code_verifier }) };
            }
            const started = await samlStart(this.samlSettings(cfg), this.samlSp(cfg), state);
            return { location: started.url, cookie: this.seal({ ...base, request_id: started.request_id }) };
        } catch (error) {
            const failure = this.failure(error);
            if (mode === 'test' && cfg) {
                await this.saveTest(cfg, uid, { ok: false, code: failure.code, error: failure.message });
                return { location: this.adminUrl(cfg.id), cookie: null };
            }
            return { location: this.signInUrl({ sso_error: failure.code }), cookie: null };
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Callbacks
    // ---------------------------------------------------------------------------------------------

    /** GET /auth/sso/oidc/:id/callback */
    async oidcCallback(configId: string, query: Record<string, unknown>, cookie: string | undefined, meta: ClientMeta): Promise<SsoRedirect> {
        return this.complete(configId, typeof query.state === 'string' ? query.state : null, cookie, meta, async (cfg, st) => {
            const { settings, secret } = this.oidcSettings(cfg);
            return oidcCallback(settings, secret, this.sp(cfg).redirect_uri, query, { state: st.state, nonce: st.nonce, code_verifier: st.verifier });
        });
    }

    /** POST /auth/sso/saml/:id/acs (HTTP-POST binding; RelayState carries the state). */
    async samlCallback(configId: string, body: Record<string, unknown>, cookie: string | undefined, meta: ClientMeta): Promise<SsoRedirect> {
        return this.complete(configId, typeof body.RelayState === 'string' ? body.RelayState : null, cookie, meta, async (cfg, st) => {
            if (typeof body.SAMLResponse !== 'string' || !body.SAMLResponse) throw new SsoProtocolError('sso_assertion_invalid', 'The identity provider sent no SAML response.');
            return samlCallback(this.samlSettings(cfg), this.samlSp(cfg), body.SAMLResponse, st.request_id, (id, ttl) => this.once(`sso:saml-assertion:${sha256(`${cfg.id}:${id}`)}`, ttl));
        });
    }

    private async complete(
        configId: string,
        stateParam: string | null,
        cookie: string | undefined,
        meta: ClientMeta,
        handshake: (cfg: SsoConfiguration, state: SignInState) => Promise<SsoIdentity>,
    ): Promise<SsoRedirect> {
        await this.rateLimit.consume(`sso-callback:${meta.ip_address ?? 'unknown'}`, 60, 300);
        const st = this.unseal(cookie);
        // Without a matching state cookie this response was not started by this browser (or it expired): drop it.
        if (!st || st.cfg !== configId || !stateParam || !sameString(st.state, stateParam) || st.exp < Date.now() || !(await this.once(`sso:state:${sha256(st.state)}`, SIGN_IN_TTL_SECONDS))) {
            await this.recordFailure(null, configId, 'sso_state_invalid', meta);
            return { location: this.signInUrl({ sso_error: 'sso_state_invalid' }), cookie: null };
        }
        const cfg = await this.prisma.ssoConfiguration.findFirst({ where: { id: configId, organization_id: st.org } });
        if (!cfg || (st.mode === 'login' && !cfg.enabled)) return { location: this.signInUrl({ sso_error: 'sso_not_available' }), cookie: null };

        if (st.mode === 'test') {
            try {
                const identity = await handshake(cfg, st);
                await this.saveTest(cfg, st.uid ?? null, await this.testReport(cfg, identity));
            } catch (error) {
                const failure = this.failure(error);
                await this.saveTest(cfg, st.uid ?? null, { ok: false, code: failure.code, error: failure.message });
            }
            return { location: this.adminUrl(cfg.id), cookie: null };
        }

        try {
            const identity = await handshake(cfg, st);
            const userId = await this.resolveUser(cfg, identity, meta);
            const token = await this.jwt.signAsync(
                { purpose: EXCHANGE_PURPOSE, sub: userId, cfg: cfg.id, next: st.next ?? null },
                { secret: this.secret(), expiresIn: EXCHANGE_TTL_SECONDS, jwtid: randomUUID() },
            );
            // Fragment, not query: never sent to servers or in Referer headers.
            return { location: `${this.appUrl()}/auth/sign-in#sso_token=${encodeURIComponent(token)}`, cookie: null };
        } catch (error) {
            const failure = this.failure(error);
            await this.recordFailure(cfg, configId, failure.code, meta);
            return { location: this.signInUrl({ sso_error: failure.code }), cookie: null };
        }
    }

    /** POST /auth/sso/exchange — the app trades the single-use token for the normal session (or the MFA step). */
    async exchange(token: string, meta: ClientMeta) {
        await this.rateLimit.consume(`sso-exchange:${meta.ip_address ?? 'unknown'}`, 30, 300);
        const payload = await this.verifyJwt<{ purpose?: string; sub?: string; cfg?: string; jti?: string; next?: string | null }>(token).catch(() => null);
        if (payload?.purpose !== EXCHANGE_PURPOSE || !payload.sub || !payload.cfg || !payload.jti) {
            throw new UnauthorizedException({ message: 'The single sign-on link expired. Sign in again.', code: 'sso_exchange_invalid' });
        }
        if (!(await this.once(`sso:exchange:${payload.jti}`, EXCHANGE_TTL_SECONDS + 60))) {
            throw new UnauthorizedException({ message: 'This single sign-on link was already used. Sign in again.', code: 'sso_exchange_used' });
        }
        const result = await this.auth.signInWithSso(payload.sub, payload.cfg, meta);
        return { ...result, next: safeNext(payload.next) };
    }

    /** GET /auth/sso/saml/:id/metadata — SP metadata XML to upload into the IdP. */
    async metadata(configId: string) {
        const cfg = isUuid(configId) ? await this.prisma.ssoConfiguration.findUnique({ where: { id: configId } }) : null;
        if (!cfg || cfg.protocol !== SsoProtocol.SAML) throw new NotFoundException({ message: 'Identity provider not found', code: 'sso_configuration_not_found' });
        return samlMetadata(this.samlSp(cfg));
    }

    // ---------------------------------------------------------------------------------------------
    // Account, membership and access (01 §65, §67, §69–71)
    // ---------------------------------------------------------------------------------------------

    private async resolveUser(cfg: SsoConfiguration, identity: SsoIdentity, meta: ClientMeta): Promise<string> {
        const email = identity.email?.trim().toLowerCase() ?? null;
        if (!email || !email.includes('@')) throw new SsoSignInError('sso_no_email', 'Your identity provider did not send an email address.');
        if (identity.email_verified === false) throw new SsoSignInError('sso_email_unverified', 'Your identity provider reports that your email address is not verified.');
        const domain = await this.prisma.organizationDomain.findFirst({ where: { domain: emailDomain(email), status: 'VERIFIED', organization_id: cfg.organization_id } });
        if (!domain) throw new SsoSignInError('sso_domain_not_verified', 'Your email domain is not verified for this organization.');

        const identifier = `${cfg.id}:${identity.subject}`.slice(0, 1000);
        const link = await this.prisma.userAuthMethod.findFirst({ where: { type: 'SSO', identifier, disabled_at: null }, include: { user: true } });
        let user = link?.user ?? (await this.prisma.user.findUnique({ where: { email } }));
        if (user && ['SUSPENDED', 'LOCKED', 'DEACTIVATED'].includes(user.status)) throw new SsoSignInError('user_inactive', 'This account is not active.');

        let membership = user ? await this.prisma.membership.findUnique({ where: { user_id_organization_id: { user_id: user.id, organization_id: cfg.organization_id } } }) : null;
        if (membership && (membership.status === 'SUSPENDED' || membership.status === 'DEACTIVATED')) {
            throw new SsoSignInError('membership_inactive', 'Your access to this organization is suspended or ended.');
        }
        const invitation = membership
            ? null
            : await this.prisma.invitation.findFirst({
                where: { organization_id: cfg.organization_id, audience: 'MEMBER', status: 'PENDING', expires_at: { gt: new Date() }, email: { equals: email, mode: 'insensitive' } },
                orderBy: { created_at: 'desc' },
            });
        // JIT provisioning needs both switches: the provider (“Auto-provision members”) and the domain (“Auto-provision”).
        const canProvision = cfg.auto_provision && domain.auto_provision;
        if (!membership && !invitation && !canProvision) {
            throw new SsoSignInError('sso_not_provisioned', 'You do not have access to this organization yet. Ask an administrator to invite you.');
        }

        const names = {
            first_name: identity.first_name?.slice(0, 80) ?? null,
            last_name: identity.last_name?.slice(0, 80) ?? null,
        };
        if (!user) {
            user = await this.prisma.user.create({
                data: {
                    email,
                    ...names,
                    display_name: [names.first_name, names.last_name].filter(Boolean).join(' ') || email.split('@')[0],
                    status: 'ACTIVE',
                    email_verified_at: new Date(),
                    default_organization_id: cfg.organization_id,
                },
            });
        } else if (user.status !== 'ACTIVE') {
            // Added by an admin before their first sign-in (INVITED / PENDING_VERIFICATION): the IdP verified the address.
            user = await this.prisma.user.update({ where: { id: user.id }, data: { status: 'ACTIVE', email_verified_at: user.email_verified_at ?? new Date(), first_name: user.first_name ?? names.first_name, last_name: user.last_name ?? names.last_name } });
        }

        let provisioned = false;
        if (!membership && invitation) {
            const accepted = await this.auth.acceptInvitationRecord(user.id, invitation);
            membership = await this.prisma.membership.findUnique({ where: { id: accepted.membership_id } });
        } else if (!membership) {
            membership = await this.prisma.membership.create({
                data: { user_id: user.id, organization_id: cfg.organization_id, type: 'INTERNAL', status: 'ACTIVE', provisioning_source: 'SSO', external_id: identity.subject.slice(0, 500) },
            });
            provisioned = true;
        } else if (membership.status === 'INVITED') {
            membership = await this.prisma.membership.update({ where: { id: membership.id }, data: { status: 'ACTIVE' } });
        }
        if (!membership.external_id) membership = await this.prisma.membership.update({ where: { id: membership.id }, data: { external_id: identity.subject.slice(0, 500) } });

        await this.prisma.userAuthMethod.upsert({
            where: { user_id_type_identifier: { user_id: user.id, type: 'SSO', identifier } },
            update: { last_used_at: new Date(), label: cfg.name },
            create: { user_id: user.id, type: 'SSO', identifier, label: cfg.name, verified_at: new Date(), last_used_at: new Date(), metadata: { sso_configuration_id: cfg.id, organization_id: cfg.organization_id, protocol: cfg.protocol } },
        });

        const changes = await this.syncGroupAccess(cfg, membership.id, identity.groups);
        // Signing in through an organization's IdP makes that organization the active one (also after the MFA step).
        await this.prisma.user.update({ where: { id: user.id }, data: { default_organization_id: cfg.organization_id } });
        await this.prisma.ssoConfiguration.update({ where: { id: cfg.id }, data: { last_sign_in_at: new Date() } });
        if (provisioned || changes) await this.authorization.invalidate(cfg.organization_id);

        const ctx = auditContext(cfg.organization_id, meta, user.id, membership.id);
        if (provisioned) {
            await this.audit.record(ctx, 'sso.user_provisioned', { resource_type: 'membership', resource_id: membership.id, metadata: { sso_configuration_id: cfg.id, user_id: user.id, email_domain: emailDomain(email) } });
        }
        if (changes) await this.audit.record(ctx, 'sso.access_synced', { resource_type: 'membership', resource_id: membership.id, metadata: { sso_configuration_id: cfg.id, ...changes } });
        return user.id;
    }

    /**
     * 01 §71 — the user's IdP groups → roles (added and revoked: only assignments this provider granted), teams, branches
     * and module access (added). Roles that are no longer assignable (draft, deprecated, portal) are skipped.
     */
    private async syncGroupAccess(cfg: SsoConfiguration, membershipId: string, groups: string[]) {
        const mappings = await this.prisma.ssoGroupMapping.findMany({ where: { sso_configuration_id: cfg.id }, include: { role: { select: { id: true, status: true, type: true } } } });
        const own = new Set(groups.map((g) => g.toLowerCase()));
        const matched = mappings.filter((m) => own.has(m.external_group.toLowerCase()));
        const wanted = new Set(matched.filter((m) => m.role && m.role.status === 'PUBLISHED' && m.role.type !== 'CUSTOMER_PORTAL').map((m) => m.role_id!));
        const current = await this.prisma.roleAssignment.findMany({ where: { membership_id: membershipId, sso_configuration_id: cfg.id, revoked_at: null }, select: { id: true, role_id: true } });
        const have = new Set(current.map((a) => a.role_id));
        const rolesAdded = [...wanted].filter((id) => !have.has(id));
        const revoke = current.filter((a) => !wanted.has(a.role_id));
        const teams = [...new Set(matched.map((m) => m.team_id).filter(Boolean))] as string[];
        const branches = [...new Set(matched.map((m) => m.branch_id).filter(Boolean))] as string[];
        const modules = [...new Set(matched.flatMap((m) => m.modules))];

        const result = await this.prisma.$transaction(async (tx) => {
            if (rolesAdded.length) {
                await tx.roleAssignment.createMany({ data: rolesAdded.map((role_id) => ({ membership_id: membershipId, role_id, scope_type: 'ORGANIZATION' as const, sso_configuration_id: cfg.id, reason: 'SSO group mapping' })) });
            }
            if (revoke.length) await tx.roleAssignment.updateMany({ where: { id: { in: revoke.map((a) => a.id) } }, data: { revoked_at: new Date() } });
            const teamsAdded = teams.length
                ? (await tx.teamMembership.createMany({ data: teams.map((team_id) => ({ team_id, membership_id: membershipId })), skipDuplicates: true })).count
                : 0;
            const branchesAdded = branches.length
                ? (await tx.membershipBranch.createMany({ data: branches.map((branch_id) => ({ membership_id: membershipId, branch_id })), skipDuplicates: true })).count
                : 0;
            if (branches.length) await tx.membership.updateMany({ where: { id: membershipId, default_branch_id: null }, data: { default_branch_id: branches[0] } });
            if (teams.length) await tx.membership.updateMany({ where: { id: membershipId, default_team_id: null }, data: { default_team_id: teams[0] } });
            // Module access is a block-list (01 §12): a mapped module is unblocked when an admin had blocked it.
            const modulesOpened = modules.length ? (await tx.membershipModuleAccess.updateMany({ where: { membership_id: membershipId, module: { in: modules }, enabled: false }, data: { enabled: true } })).count : 0;
            return { teamsAdded, branchesAdded, modulesOpened };
        });
        const changed = rolesAdded.length || revoke.length || result.teamsAdded || result.branchesAdded || result.modulesOpened;
        return changed
            ? { groups_matched: matched.map((m) => m.external_group), roles_added: rolesAdded, roles_revoked: revoke.map((a) => a.role_id), teams_added: result.teamsAdded, branches_added: result.branchesAdded, modules_opened: result.modulesOpened }
            : null;
    }

    // ---------------------------------------------------------------------------------------------
    // Test sign-in (admin)
    // ---------------------------------------------------------------------------------------------

    /** What the admin sees after a test: who the IdP vouched for, the groups, and anything that would block real sign-ins. */
    private async testReport(cfg: SsoConfiguration, identity: SsoIdentity) {
        const warnings: string[] = [];
        const email = identity.email?.trim().toLowerCase() ?? null;
        let blocking: string | null = null;
        if (!email) blocking = 'The identity provider did not send an email address. Map the email attribute.';
        else if (identity.email_verified === false) blocking = 'The identity provider reports the email address as not verified.';
        else if (!(await this.prisma.organizationDomain.findFirst({ where: { domain: emailDomain(email), status: 'VERIFIED', organization_id: cfg.organization_id }, select: { id: true } }))) {
            blocking = `${emailDomain(email)} is not a verified domain of your organization. Verify it on the Domains page.`;
        }
        const mappings = await this.prisma.ssoGroupMapping.findMany({ where: { sso_configuration_id: cfg.id }, select: { external_group: true } });
        const own = new Set(identity.groups.map((g) => g.toLowerCase()));
        const matched = mappings.filter((m) => own.has(m.external_group.toLowerCase())).map((m) => m.external_group);
        if (mappings.length && !identity.groups.length) warnings.push('No groups were sent, so group mappings cannot apply. Add a groups attribute or claim.');
        else if (mappings.length && !matched.length) warnings.push('None of the groups sent matches a group mapping.');
        return {
            ok: !blocking,
            ...(blocking && { code: 'sso_test_blocked', error: blocking }),
            email,
            name: [identity.first_name, identity.last_name].filter(Boolean).join(' ') || null,
            groups: identity.groups.slice(0, 50),
            matched_groups: matched,
            warnings,
        };
    }

    private async saveTest(cfg: SsoConfiguration, userId: string | null, result: Record<string, unknown> & { ok: boolean }) {
        const at = new Date();
        await this.prisma.ssoConfiguration.update({
            where: { id: cfg.id },
            data: { last_test: { ...result, at: at.toISOString() } as Prisma.InputJsonValue, tested_at: result.ok ? at : null },
        });
        const ctx = auditContext(cfg.organization_id, {}, userId, null);
        await this.audit.record(ctx, 'sso.test_completed', {
            resource_type: 'sso_configuration',
            resource_id: cfg.id,
            outcome: result.ok ? 'SUCCESS' : 'FAILURE',
            metadata: { ok: result.ok, code: result.code ?? null, groups_received: Array.isArray(result.groups) ? result.groups.length : 0 },
        });
    }

    // ---------------------------------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------------------------------

    private oidcSettings(cfg: SsoConfiguration): { settings: OidcSettings; secret: string } {
        const stored = (cfg.config ?? {}) as StoredSsoConfig;
        const parsed = OidcConfigSchema.safeParse(publicSsoSettings(stored));
        const secret = readSsoSecrets(stored).client_secret;
        if (!parsed.success || !secret) throw new SsoProtocolError('sso_incomplete', 'The identity provider settings are incomplete.');
        return { settings: parsed.data as OidcSettings, secret };
    }

    private samlSettings(cfg: SsoConfiguration): SamlSettings {
        const parsed = SamlConfigSchema.safeParse(publicSsoSettings((cfg.config ?? {}) as StoredSsoConfig));
        if (!parsed.success) throw new SsoProtocolError('sso_incomplete', 'The identity provider settings are incomplete.');
        return parsed.data as SamlSettings;
    }

    private sp(cfg: SsoConfiguration) {
        return serviceProviderInfo(this.apiUrl(), cfg.id, cfg.protocol);
    }

    private samlSp(cfg: SsoConfiguration) {
        const sp = this.sp(cfg);
        return { entity_id: sp.entity_id, acs_url: sp.acs_url };
    }

    private seal(state: SignInState) {
        return encryptSecret(JSON.stringify(state));
    }

    private unseal(cookie: string | undefined): SignInState | null {
        if (!cookie) return null;
        try {
            return JSON.parse(decryptSecret(cookie)) as SignInState;
        } catch {
            return null;
        }
    }

    /** Single use across instances when Redis is available (state, exchange token, SAML assertion IDs). */
    private async once(key: string, ttlSeconds: number) {
        const count = await this.redis.hit(key, ttlSeconds);
        return count === null || count === 1;
    }

    private failure(error: unknown): { code: string; message: string } {
        if (error instanceof SsoSignInError || error instanceof SsoProtocolError) return { code: error.code, message: error.message };
        if (error instanceof BadRequestException || error instanceof UnauthorizedException) {
            const body = error.getResponse() as { code?: string; message?: string };
            return { code: body?.code ?? 'sso_failed', message: body?.message ?? 'Single sign-on failed.' };
        }
        const body = (error as { getResponse?: () => { code?: string; message?: string } })?.getResponse?.();
        if (body?.code) return { code: body.code, message: body.message ?? 'Single sign-on failed.' };
        this.logger.warn(`SSO sign-in failed: ${(error as Error)?.name ?? 'Error'}`);
        return { code: 'sso_failed', message: 'Single sign-on failed. Try again or contact your administrator.' };
    }

    private async recordFailure(cfg: SsoConfiguration | null, configId: string, code: string, meta: ClientMeta) {
        await this.audit.record(cfg ? auditContext(cfg.organization_id, meta, null, null) : null, 'user.login_failed', {
            resource_type: 'sso_configuration',
            resource_id: isUuid(configId) ? configId : null,
            outcome: 'FAILURE',
            metadata: { method: 'sso', reason: code, ip: meta.ip_address ?? null, user_agent: meta.user_agent ?? null },
        });
    }

    private verifyJwt<T extends object>(token: string): Promise<T> {
        return this.jwt.verifyAsync<T>(token, { secret: this.secret() });
    }

    private secret() {
        return this.config.get<string>('JWT_SECRET');
    }

    private apiUrl() {
        return (this.config.get<string>('API_URL') ?? 'http://localhost:3000').replace(/\/+$/, '');
    }

    private appUrl() {
        return (this.config.get<string>('APP_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
    }

    private signInUrl(params: Record<string, string>) {
        return `${this.appUrl()}/auth/sign-in?${new URLSearchParams(params)}`;
    }

    private adminUrl(configId: string) {
        return `${this.appUrl()}/admin/sso?sso_test=${encodeURIComponent(configId)}`;
    }
}

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function sameString(a: string, b: string) {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Audit-only context for events written before a session exists (SSO sign-in, provisioning, tests): the organization
 * and the person involved, channel `ui`. It carries no permissions and is never used for authorization.
 */
function auditContext(organizationId: string, meta: ClientMeta, userId: string | null, membershipId: string | null): OrgContext {
    return {
        organization_id: organizationId,
        user_id: userId,
        membership_id: membershipId,
        service_account_id: null,
        api_key_id: null,
        actor_type: userId ? 'USER' : 'SYSTEM',
        channel: 'ui',
        ip_address: meta.ip_address ?? null,
        user_agent: meta.user_agent ?? null,
    } as unknown as OrgContext;
}
