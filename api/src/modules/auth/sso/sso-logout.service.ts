import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { SsoConfiguration, SsoProtocol, UserSession } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RedisService } from '@/core/databases/redis/redis.service';
import { AuditService } from '@/shared/audit/audit.service';
import { CredentialsService } from '@/shared/authorization/credentials.service';
import { decryptSecret } from '@/shared/utils/crypto/secret-box.utils';
import { OidcConfigSchema, SamlConfigSchema } from '../../admin/sso/dto/sso.dto';
import { publicSsoSettings, readSsoSecrets, serviceProviderInfo, StoredSsoConfig } from '../../admin/sso/sso-config.utils';
import { oidcLogoutUrl, samlLogoutMessage, samlLogoutResponseUrl, samlLogoutUrl, SIGN_IN_TTL_SECONDS } from './sso-protocols';
import { ssoAuditContext } from './sso-audit-context';
import { OidcSettings, SamlSettings } from '../../admin/sso/interfaces/sso-config.interface';
import { LogoutRequestStore, SamlSp } from './interfaces/sso-protocols.interface';
import { sha256 } from '@/shared/utils/crypto/hash.utils';
import { isUuid } from '@/shared/utils/uuid/uuid.utils';
import { apiBaseUrl, appBaseUrl } from '@/shared/config/app-urls';

type SessionRef = Pick<UserSession, 'id' | 'user_id' | 'sso_configuration_id' | 'sso_subject' | 'sso_session_index' | 'sso_name_id_format' | 'sso_id_token_encrypted'>;

/**
 * Single logout (01 §69):
 * - sign-out in the app ends the platform session first, then {@link logoutUrl} sends the browser to the identity
 *   provider to end its session too — OIDC RP-initiated logout (end_session_endpoint + id_token_hint) or a signed SAML
 *   LogoutRequest to the IdP's SLO URL;
 * - an IdP-initiated SAML LogoutRequest at /auth/sso/saml/:id/slo ends every platform session signed in with that
 *   NameID (and SessionIndex when sent) through that provider, then answers with a signed LogoutResponse.
 * The IdP's own LogoutResponse and the OIDC post-logout redirect land on the sign-in page.
 */
@Injectable()
export class SsoLogoutService {
    private readonly logger = new Logger(SsoLogoutService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
        private readonly redis: RedisService,
        private readonly audit: AuditService,
        private readonly credentials: CredentialsService,
    ) { }

    /** Where to send the browser after the platform session ended; null when the provider has no logout endpoint. */
    async logoutUrl(session: SessionRef): Promise<string | null> {
        if (!session.sso_configuration_id || !session.sso_subject) return null;
        const cfg = await this.prisma.ssoConfiguration.findUnique({ where: { id: session.sso_configuration_id } });
        if (!cfg) return null;
        try {
            const sp = serviceProviderInfo(this.apiUrl(), cfg.id, cfg.protocol);
            if (cfg.protocol === SsoProtocol.OIDC) {
                const parsed = OidcConfigSchema.safeParse(publicSsoSettings(cfg.config as StoredSsoConfig));
                const secret = readSsoSecrets(cfg.config as StoredSsoConfig).client_secret;
                if (!parsed.success || !secret) return null;
                const idToken = session.sso_id_token_encrypted ? decryptSecret(session.sso_id_token_encrypted) : null;
                return await oidcLogoutUrl(parsed.data as OidcSettings, secret, sp.redirect_uri!, idToken, sp.post_logout_redirect_uri!, randomBytes(16).toString('base64url'));
            }
            const settings = this.samlSettings(cfg);
            if (!settings) return null;
            return await samlLogoutUrl(settings, this.samlSp(cfg), { subject: session.sso_subject, name_id_format: session.sso_name_id_format, session_index: session.sso_session_index }, randomBytes(16).toString('base64url'), this.requestStore());
        } catch (error) {
            // Sign-out already happened here; the identity provider session just stays open.
            this.logger.warn(`Single logout URL for ${cfg.protocol} provider failed: ${(error as Error)?.message?.slice(0, 200)}`);
            return null;
        }
    }

    /** GET / POST /auth/sso/saml/:id/slo — returns where the browser goes next. */
    async samlSlo(configId: string, input: { query?: string; body?: Record<string, unknown> }, meta: { ip_address?: string | null; user_agent?: string | null }): Promise<string> {
        const cfg = isUuid(configId) ? await this.prisma.ssoConfiguration.findFirst({ where: { id: configId, protocol: SsoProtocol.SAML } }) : null;
        const settings = cfg ? this.samlSettings(cfg) : null;
        if (!cfg || !settings) return this.signInUrl({ sso_error: 'sso_not_available' });
        let message: Awaited<ReturnType<typeof samlLogoutMessage>>;
        try {
            message = await samlLogoutMessage(settings, this.samlSp(cfg), input, this.requestStore());
        } catch (error) {
            const code = (error as { code?: string })?.code ?? 'sso_logout_invalid';
            this.logger.warn(`SAML logout message refused (${code}): ${(error as Error)?.message?.slice(0, 200)}`);
            await this.audit.record(ssoAuditContext(cfg.organization_id, meta, null, null), 'sso.single_logout', {
                resource_type: 'sso_configuration',
                resource_id: cfg.id,
                outcome: 'FAILURE',
                metadata: { direction: 'idp_initiated', reason: code },
            });
            return this.signInUrl({ sso_error: code });
        }
        // Answer to our own LogoutRequest: the platform session already ended when the user signed out.
        if (message.kind === 'response') return this.signInUrl({ signed_out: 'sso' });

        const request = message.request;
        const where = {
            sso_configuration_id: cfg.id,
            sso_subject: request.nameID,
            revoked_at: null,
            ...(request.sessionIndex && { sso_session_index: request.sessionIndex }),
        };
        const sessions = await this.prisma.userSession.findMany({ where, select: { id: true, user_id: true } });
        if (sessions.length) {
            await this.prisma.userSession.updateMany({ where: { id: { in: sessions.map((s) => s.id) } }, data: { revoked_at: new Date(), revoked_reason: 'sso_single_logout' } });
            await Promise.all(sessions.map((s) => this.credentials.markSessionRevoked(s.id)));
        }
        const userIds = [...new Set(sessions.map((s) => s.user_id))];
        await this.audit.record(ssoAuditContext(cfg.organization_id, meta, userIds.length === 1 ? userIds[0] : null, null), 'sso.single_logout', {
            resource_type: 'sso_configuration',
            resource_id: cfg.id,
            metadata: { direction: 'idp_initiated', sessions_ended: sessions.length, user_ids: userIds },
        });
        return samlLogoutResponseUrl(settings, this.samlSp(cfg), request, message.relay_state, this.requestStore());
    }

    /** GET /auth/sso/oidc/:id/logout — the provider's post-logout redirect. */
    oidcLoggedOut() {
        return this.signInUrl({ signed_out: 'sso' });
    }

    /** Recorded when the app's sign-out also leaves the identity provider. */
    async recordSpInitiated(session: SessionRef, organizationId: string | null) {
        if (!session.sso_configuration_id) return;
        const cfg = await this.prisma.ssoConfiguration.findUnique({ where: { id: session.sso_configuration_id }, select: { id: true, organization_id: true } });
        if (!cfg) return;
        await this.audit.record(ssoAuditContext(organizationId ?? cfg.organization_id, {}, session.user_id, null), 'sso.single_logout', {
            resource_type: 'sso_configuration',
            resource_id: cfg.id,
            metadata: { direction: 'sp_initiated', session_id: session.id },
        });
    }

    // ---------------------------------------------------------------------------------------------

    private samlSettings(cfg: SsoConfiguration): SamlSettings | null {
        const parsed = SamlConfigSchema.safeParse(publicSsoSettings((cfg.config ?? {}) as StoredSsoConfig));
        return parsed.success ? (parsed.data as SamlSettings) : null;
    }

    private samlSp(cfg: SsoConfiguration): SamlSp {
        return spOf(this.apiUrl(), cfg);
    }

    /** LogoutRequest IDs we sent, until the IdP's LogoutResponse names them (single use). */
    private requestStore(): LogoutRequestStore {
        return {
            save: (id) => this.redis.set(`sso:slo-request:${sha256(id)}`, 1, SIGN_IN_TTL_SECONDS),
            has: async (id) => !!(await this.redis.get<number>(`sso:slo-request:${sha256(id)}`)),
            take: async (id) => {
                const key = `sso:slo-request:${sha256(id)}`;
                const found = await this.redis.get<number>(key);
                if (found) await this.redis.del(key);
                return !!found;
            },
        };
    }

    private apiUrl() {
        return apiBaseUrl(this.config);
    }

    private signInUrl(params: Record<string, string>) {
        const app = appBaseUrl(this.config);
        return `${app}/auth/sign-in?${new URLSearchParams(params)}`;
    }
}

/** SAML service-provider values of a provider, with its decrypted signing key (only for signing; never returned). */
export function spOf(apiUrl: string, cfg: SsoConfiguration): SamlSp {
    const sp = serviceProviderInfo(apiUrl, cfg.id, SsoProtocol.SAML);
    return {
        entity_id: sp.entity_id!,
        acs_url: sp.acs_url!,
        slo_url: sp.slo_url!,
        certificate: cfg.sp_certificate,
        private_key: cfg.sp_private_key_encrypted ? decryptSecret(cfg.sp_private_key_encrypted) : null,
    };
}

