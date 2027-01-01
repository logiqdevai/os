import { Profile } from '@node-saml/node-saml';

export interface SsoIdentity {
    /** Stable subject at the IdP: OIDC `sub`, SAML NameID. */
    subject: string;
    email: string | null;
    email_verified: boolean | null;
    first_name: string | null;
    last_name: string | null;
    groups: string[];
    /** What single logout needs later (stored on the session): SAML SessionIndex + NameID format, OIDC `sid` + ID token. */
    session: SsoSessionRef;
}

export interface SsoSessionRef {
    session_index: string | null;
    name_id_format: string | null;
    id_token: string | null;
}

/** Service-provider side of one SAML provider: its URLs and its own signing key pair (01 §69 single logout). */
export interface SamlSp {
    entity_id: string;
    acs_url: string;
    slo_url: string;
    certificate: string | null;
    private_key: string | null;
}

export interface OidcStart {
    url: string;
    nonce: string;
    code_verifier: string;
}

/** Where LogoutRequest IDs we sent are kept until the IdP's LogoutResponse names them (Redis, 10 minutes). */
export interface LogoutRequestStore {
    save(id: string): Promise<void>;
    /** Whether the ID is pending (not removed). */
    has(id: string): Promise<boolean>;
    /** Removes the ID; true when it was pending. */
    take(id: string): Promise<boolean>;
}

export type SamlLogoutMessage =
    | { kind: 'request'; request: Profile; relay_state: string | null }
    | { kind: 'response'; relay_state: string | null };
