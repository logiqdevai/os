export type Mode = 'login' | 'test';

/** Encrypted (secret-box) content of the state cookie. Holds PKCE verifier / nonce / SAML request id; never sent to the IdP. */
export interface SignInState {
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
