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
