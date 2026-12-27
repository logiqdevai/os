import { decryptSecret, encryptSecret } from '@/shared/utils/crypto/secret-box.utils';

/**
 * The identity-provider session behind a platform session (01 §69 single logout): carried sealed (secret-box) from the
 * SSO callback through the exchange token and the MFA step to UserSession, where it lets sign-out end the IdP session
 * too and lets an IdP-initiated logout find the sessions to end. Never logged, audited or returned.
 */
export interface SsoSessionLink {
    sso_configuration_id: string;
    /** SAML NameID or OIDC `sub`. */
    subject: string;
    /** SAML SessionIndex or OIDC `sid`. */
    session_index: string | null;
    name_id_format: string | null;
    /** OIDC only: the ID token, sent back as id_token_hint. */
    id_token: string | null;
}

export const sealSsoSessionLink = (link: SsoSessionLink) => encryptSecret(JSON.stringify(link));

export function openSsoSessionLink(sealed: unknown): SsoSessionLink | null {
    if (typeof sealed !== 'string' || !sealed) return null;
    try {
        const link = JSON.parse(decryptSecret(sealed)) as SsoSessionLink;
        return link?.sso_configuration_id && link.subject ? link : null;
    } catch {
        return null;
    }
}

/** UserSession columns for a link (the ID token is stored encrypted). */
export const ssoSessionColumns = (link: SsoSessionLink | null) =>
    link
        ? {
            sso_configuration_id: link.sso_configuration_id,
            sso_subject: link.subject.slice(0, 1000),
            sso_session_index: link.session_index?.slice(0, 500) ?? null,
            sso_name_id_format: link.name_id_format?.slice(0, 300) ?? null,
            sso_id_token_encrypted: link.id_token ? encryptSecret(link.id_token) : null,
        }
        : {};
