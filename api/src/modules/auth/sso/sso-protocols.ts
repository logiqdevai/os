import { CacheItem, CacheProvider, Profile, SAML, ValidateInResponseTo } from '@node-saml/node-saml';
import { BaseClient, custom, generators, Issuer } from 'openid-client';
import { checkOutboundUrl, guardedLookup } from '@/shared/utils/safe-url/safe-url';
import { OidcSettings, SamlSettings, SsoAttributeMapping } from '../../admin/sso/sso-config.utils';

/**
 * Protocol adapters for SSO sign-in (01 §6, §69). They only speak the protocol and return a normalized identity; who
 * may sign in, provisioning and sessions are decided by SsoSignInService. Nothing here logs tokens or assertions.
 */

/** Allowed difference between our clock and the identity provider's (ID token iat/exp, SAML NotBefore/NotOnOrAfter). */
export const CLOCK_SKEW_SECONDS = 120;
/** How long a started sign-in may take at the identity provider. */
export const SIGN_IN_TTL_SECONDS = 600;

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

export class SsoProtocolError extends Error {
    constructor(
        readonly code: string,
        message: string,
    ) {
        super(message);
    }
}

const first = (value: unknown): string | null => {
    const v = Array.isArray(value) ? value[0] : value;
    return typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null;
};
const list = (value: unknown): string[] =>
    (Array.isArray(value) ? value : value == null ? [] : [value])
        .map((v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''))
        .filter(Boolean)
        .slice(0, 500);
const pick = (source: Record<string, unknown>, keys: (string | undefined)[]) => {
    for (const key of keys) if (key && source[key] != null) return source[key];
    return undefined;
};
const trimSlash = (url: string) => url.replace(/\/+$/, '');

// -------------------------------------------------------------------------------------------------
// OpenID Connect — authorization code flow with PKCE (S256), state and nonce
// -------------------------------------------------------------------------------------------------

const OIDC_DEFAULTS: Required<SsoAttributeMapping> = { email: 'email', first_name: 'given_name', last_name: 'family_name', groups: 'groups' };
const DISCOVERY_CACHE_MS = 60 * 60_000;
const discoveryCache = new Map<string, { at: number; issuer: Issuer<BaseClient> }>();

/** Every request openid-client makes (discovery, JWKS, token, userinfo) goes to public addresses only, with a timeout. */
const httpOptions = (url: URL) => {
    const problem = checkOutboundUrl(url.href);
    if (problem) throw new SsoProtocolError('sso_unsafe_url', `The identity provider URL is not allowed: ${problem}`);
    return { lookup: guardedLookup as any, timeout: 10_000 };
};
Issuer[custom.http_options] = httpOptions;

async function discover(settings: OidcSettings): Promise<Issuer<BaseClient>> {
    const url = settings.discovery_url || settings.issuer;
    const cached = discoveryCache.get(url);
    if (cached && Date.now() - cached.at < DISCOVERY_CACHE_MS) return cached.issuer;
    let issuer: Issuer<BaseClient>;
    try {
        issuer = await Issuer.discover(url);
    } catch (error) {
        if (error instanceof SsoProtocolError) throw error;
        throw new SsoProtocolError('sso_discovery_failed', 'Could not read the identity provider’s OpenID configuration. Check the issuer or discovery URL.');
    }
    // The discovery document must describe the configured issuer: ID tokens are then checked against it.
    if (trimSlash(String(issuer.metadata.issuer)) !== trimSlash(settings.issuer)) {
        throw new SsoProtocolError('sso_issuer_mismatch', `The discovery document names issuer “${issuer.metadata.issuer}”, not the configured issuer.`);
    }
    discoveryCache.set(url, { at: Date.now(), issuer });
    return issuer;
}

async function oidcClient(settings: OidcSettings, clientSecret: string, redirectUri: string) {
    const issuer = await discover(settings);
    const client = new issuer.Client({ client_id: settings.client_id, client_secret: clientSecret, redirect_uris: [redirectUri], response_types: ['code'] });
    client[custom.clock_tolerance] = CLOCK_SKEW_SECONDS;
    client[custom.http_options] = httpOptions;
    return client;
}

export interface OidcStart {
    url: string;
    nonce: string;
    code_verifier: string;
}

export async function oidcStart(settings: OidcSettings, clientSecret: string, redirectUri: string, state: string, loginHint?: string | null): Promise<OidcStart> {
    const client = await oidcClient(settings, clientSecret, redirectUri);
    const nonce = generators.nonce();
    const code_verifier = generators.codeVerifier();
    const scopes = new Set(['openid', 'email', 'profile', ...(settings.scopes ?? [])]);
    const url = client.authorizationUrl({
        scope: [...scopes].join(' '),
        state,
        nonce,
        code_challenge: generators.codeChallenge(code_verifier),
        code_challenge_method: 'S256',
        ...(loginHint && { login_hint: loginHint }),
    });
    return { url, nonce, code_verifier };
}

/**
 * Exchange the code (PKCE verifier, state and nonce are checked by openid-client together with the ID token signature,
 * issuer, audience, expiry and clock skew). Missing claims are read from the userinfo endpoint.
 */
export async function oidcCallback(
    settings: OidcSettings,
    clientSecret: string,
    redirectUri: string,
    query: Record<string, unknown>,
    checks: { state: string; nonce: string; code_verifier: string },
): Promise<SsoIdentity> {
    if (typeof query.error === 'string') {
        throw new SsoProtocolError('sso_idp_error', `The identity provider refused the sign-in (${query.error.slice(0, 100)}).`);
    }
    const client = await oidcClient(settings, clientSecret, redirectUri);
    let claims: Record<string, unknown>;
    let accessToken: string | undefined;
    let idToken: string | null;
    try {
        const params = client.callbackParams(`/?${new URLSearchParams(Object.entries(query).filter(([, v]) => typeof v === 'string') as [string, string][]).toString()}`);
        const tokens = await client.callback(redirectUri, params, { state: checks.state, nonce: checks.nonce, code_verifier: checks.code_verifier, response_type: 'code' });
        claims = tokens.claims() as Record<string, unknown>;
        accessToken = tokens.access_token;
        idToken = tokens.id_token ?? null;
    } catch (error) {
        if (error instanceof SsoProtocolError) throw error;
        // openid-client messages describe the failed check (state mismatch, nonce, signature, iss, aud, exp…), never the token.
        throw new SsoProtocolError('sso_token_invalid', `The identity provider response could not be verified: ${String((error as Error)?.message ?? 'unknown error').slice(0, 200)}`);
    }
    const map = { ...OIDC_DEFAULTS, ...stripEmpty(settings.attribute_mapping) };
    if (accessToken && (pick(claims, [map.email]) == null || pick(claims, [map.groups]) == null) && client.issuer.metadata.userinfo_endpoint) {
        try {
            const info = (await client.userinfo(accessToken)) as Record<string, unknown>;
            // userinfo must describe the same subject as the ID token (OIDC Core §5.3.2).
            if (info.sub === claims.sub) claims = { ...info, ...claims };
        } catch {
            /* userinfo is optional */
        }
    }
    const subject = first(claims.sub);
    if (!subject) throw new SsoProtocolError('sso_no_subject', 'The identity provider did not send a subject (sub).');
    return {
        subject,
        email: first(pick(claims, [map.email, 'email', 'preferred_username', 'upn'])),
        email_verified: typeof claims.email_verified === 'boolean' ? claims.email_verified : claims.email_verified === 'false' ? false : null,
        first_name: first(pick(claims, [map.first_name])),
        last_name: first(pick(claims, [map.last_name])),
        groups: list(pick(claims, [map.groups])),
        session: { session_index: first(claims.sid), name_id_format: null, id_token: idToken },
    };
}

/**
 * OpenID Connect RP-initiated logout 1.0: the provider's end_session_endpoint with the ID token as id_token_hint and the
 * registered post-logout redirect URI. Null when the provider does not publish an end_session_endpoint.
 */
export async function oidcLogoutUrl(settings: OidcSettings, clientSecret: string, redirectUri: string, idToken: string | null, postLogoutRedirectUri: string, state: string) {
    const client = await oidcClient(settings, clientSecret, redirectUri);
    if (!client.issuer.metadata.end_session_endpoint) return null;
    return client.endSessionUrl({ post_logout_redirect_uri: postLogoutRedirectUri, state, ...(idToken ? { id_token_hint: idToken } : { client_id: settings.client_id }) });
}

// -------------------------------------------------------------------------------------------------
// SAML 2.0 — SP-initiated, HTTP-Redirect AuthnRequest, HTTP-POST response to the ACS URL
// -------------------------------------------------------------------------------------------------

const SAML_EMAIL = ['email', 'mail', 'emailAddress', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress', 'urn:oid:0.9.2342.19200300.100.1.3'];
const SAML_FIRST = ['firstName', 'first_name', 'givenName', 'given_name', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname', 'urn:oid:2.5.4.42'];
const SAML_LAST = ['lastName', 'last_name', 'surname', 'sn', 'family_name', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname', 'urn:oid:2.5.4.4'];
const SAML_GROUPS = ['groups', 'Groups', 'memberOf', 'http://schemas.microsoft.com/ws/2008/06/identity/claims/groups', 'http://schemas.xmlsoap.org/claims/Group'];

/**
 * node-saml cache for one sign-in. The AuthnRequest ID travels in the encrypted state cookie of the browser that
 * started the sign-in, so InResponseTo is checked without shared server state and a response can only complete the
 * request this browser sent. Assertion IDs are remembered in Redis (when available) so one assertion is accepted once.
 */
class SignInCache implements CacheProvider {
    readonly ids = new Map<string, string>();
    constructor(
        requestId: string | null,
        private readonly remember: (assertionId: string, ttlSeconds: number) => Promise<boolean>,
    ) {
        if (requestId) this.ids.set(requestId, new Date().toISOString());
    }
    async saveAsync(key: string, value: string): Promise<CacheItem | null> {
        this.ids.set(key, value);
        return { value, createdAt: Date.now() };
    }
    async getAsync(key: string) {
        return this.ids.get(key) ?? null;
    }
    async removeAsync(key: string | null) {
        if (!key) return null;
        const value = this.ids.get(key) ?? null;
        this.ids.delete(key);
        return value;
    }
    async consumeAsync(key: string) {
        return this.removeAsync(key);
    }
    async saveIfAbsentAsync(key: string, _value: string, expiresAtMs: number) {
        return this.remember(key, Math.max(60, Math.ceil((expiresAtMs - Date.now()) / 1000)));
    }
}

const splitCertificates = (pem: string) => pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [pem];

function samlClient(settings: SamlSettings, sp: SamlSp, cache: CacheProvider) {
    return new SAML({
        ...samlClientOptions(settings, sp),
        // The assertion must be signed by the IdP certificate; a signed response alone is not required (IdP defaults differ).
        wantAuthnResponseSigned: false,
        maxAssertionAgeMs: SIGN_IN_TTL_SECONDS * 1000,
        validateInResponseTo: ValidateInResponseTo.always,
        requestIdExpirationPeriodMs: SIGN_IN_TTL_SECONDS * 1000,
        rejectReplayedAssertions: true,
        cacheProvider: cache,
        // No NameIDPolicy format: each IdP sends its configured NameID; the email comes from attributes when present.
        disableRequestedAuthnContext: true,
    });
}

export async function samlStart(settings: SamlSettings, sp: SamlSp, relayState: string) {
    const cache = new SignInCache(null, async () => true);
    const url = await samlClient(settings, sp, cache).getAuthorizeUrlAsync(relayState, {});
    const [requestId] = [...cache.ids.keys()];
    if (!requestId) throw new SsoProtocolError('sso_request_failed', 'Could not create the SAML request.');
    return { url, request_id: requestId };
}

/** Validates signature, issuer, audience, recipient, InResponseTo, time conditions and replay, then maps attributes. */
export async function samlCallback(
    settings: SamlSettings,
    sp: SamlSp,
    samlResponse: string,
    requestId: string,
    remember: (assertionId: string, ttlSeconds: number) => Promise<boolean>,
): Promise<SsoIdentity> {
    let profile: Profile | null;
    try {
        ({ profile } = await samlClient(settings, sp, new SignInCache(requestId, remember)).validatePostResponseAsync({ SAMLResponse: samlResponse }));
    } catch (error) {
        throw new SsoProtocolError('sso_assertion_invalid', `The SAML response could not be verified: ${String((error as Error)?.message ?? 'unknown error').slice(0, 200)}`);
    }
    if (!profile?.nameID) throw new SsoProtocolError('sso_no_subject', 'The SAML assertion has no NameID.');
    const attrs = profile as Record<string, unknown>;
    const map = stripEmpty(settings.attribute_mapping);
    const nameIdEmail = /^[^@\s]+@[^@\s]+$/.test(profile.nameID) ? profile.nameID : null;
    return {
        subject: profile.nameID,
        email: first(pick(attrs, [map.email, ...SAML_EMAIL])) ?? nameIdEmail,
        email_verified: null,
        first_name: first(pick(attrs, [map.first_name, ...SAML_FIRST])),
        last_name: first(pick(attrs, [map.last_name, ...SAML_LAST])),
        groups: list(pick(attrs, [map.groups, ...SAML_GROUPS])),
        session: { session_index: profile.sessionIndex ?? null, name_id_format: profile.nameIDFormat ?? null, id_token: null },
    };
}

// -------------------------------------------------------------------------------------------------
// SAML 2.0 single logout — HTTP-Redirect (and HTTP-POST from the IdP), signed with the SP key
// -------------------------------------------------------------------------------------------------

/** Where LogoutRequest IDs we sent are kept until the IdP's LogoutResponse names them (Redis, 10 minutes). */
export interface LogoutRequestStore {
    save(id: string): Promise<void>;
    /** Whether the ID is pending (not removed). */
    has(id: string): Promise<boolean>;
    /** Removes the ID; true when it was pending. */
    take(id: string): Promise<boolean>;
}

class LogoutCache implements CacheProvider {
    constructor(private readonly store: LogoutRequestStore) { }
    async saveAsync(key: string, value: string): Promise<CacheItem | null> {
        await this.store.save(key);
        return { value, createdAt: Date.now() };
    }
    // node-saml first checks InResponseTo (get), then retires it (consume): get must not remove the ID.
    async getAsync(key: string) {
        return (await this.store.has(key)) ? new Date().toISOString() : null;
    }
    async removeAsync(key: string | null) {
        return key && (await this.store.take(key)) ? key : null;
    }
    async consumeAsync(key: string) {
        return this.removeAsync(key);
    }
}

const logoutClient = (settings: SamlSettings, sp: SamlSp, store: LogoutRequestStore) =>
    new SAML({
        ...samlClientOptions(settings, sp),
        cacheProvider: new LogoutCache(store),
        // A LogoutResponse must answer a LogoutRequest this API sent (its ID is in the store).
        validateInResponseTo: ValidateInResponseTo.ifPresent,
        rejectReplayedAssertions: false,
    });

/** Options shared by sign-in and logout. The SP key (when present) signs AuthnRequests and logout messages. */
function samlClientOptions(settings: SamlSettings, sp: SamlSp) {
    return {
        entryPoint: settings.sso_url,
        issuer: sp.entity_id,
        audience: sp.entity_id,
        callbackUrl: sp.acs_url,
        idpCert: splitCertificates(settings.certificate),
        idpIssuer: settings.idp_entity_id,
        ...(sp.private_key && { privateKey: sp.private_key }),
        ...(settings.slo_url && { logoutUrl: settings.slo_url }),
        logoutCallbackUrl: sp.slo_url,
        acceptedClockSkewMs: CLOCK_SKEW_SECONDS * 1000,
        identifierFormat: null,
        signatureAlgorithm: 'sha256' as const,
        wantAssertionsSigned: true,
    };
}

/** SP-initiated single logout: the signed LogoutRequest URL at the IdP's SLO endpoint (null when SLO is not set up). */
export async function samlLogoutUrl(settings: SamlSettings, sp: SamlSp, ref: { subject: string; name_id_format: string | null; session_index: string | null }, relayState: string, store: LogoutRequestStore) {
    if (!settings.slo_url || !sp.private_key) return null;
    return logoutClient(settings, sp, store).getLogoutUrlAsync(
        { issuer: settings.idp_entity_id, nameID: ref.subject, nameIDFormat: ref.name_id_format ?? 'urn:oasis:names:tc:SAML:1.1:nameid-format:unspecified', ...(ref.session_index && { sessionIndex: ref.session_index }) } as Profile,
        relayState,
        {},
    );
}

export type SamlLogoutMessage =
    | { kind: 'request'; request: Profile; relay_state: string | null }
    | { kind: 'response'; relay_state: string | null };

/**
 * A LogoutRequest (IdP-initiated) or LogoutResponse (answer to ours) at the SLO endpoint, over HTTP-Redirect (raw query
 * string) or HTTP-POST (form body). The IdP's signature is required on requests: an unsigned one could sign anybody out.
 */
export async function samlLogoutMessage(settings: SamlSettings, sp: SamlSp, input: { query?: string; body?: Record<string, unknown> }, store: LogoutRequestStore): Promise<SamlLogoutMessage> {
    const saml = logoutClient(settings, sp, store);
    try {
        if (input.query && /(^|&)(SAMLRequest|SAMLResponse)=/.test(input.query)) {
            const isRequest = /(^|&)SAMLRequest=/.test(input.query);
            if (isRequest && !/(^|&)Signature=/.test(input.query)) throw new SsoProtocolError('sso_logout_unsigned', 'The identity provider sent an unsigned logout request.');
            const result = await saml.validateRedirectAsync(input.query);
            return result.profile ? { kind: 'request', request: result.profile, relay_state: result.relayState ?? null } : { kind: 'response', relay_state: result.relayState ?? null };
        }
        const body = input.body ?? {};
        const relay = typeof body.RelayState === 'string' ? body.RelayState : null;
        if (typeof body.SAMLRequest === 'string') {
            const { profile } = await saml.validatePostRequestAsync({ SAMLRequest: body.SAMLRequest });
            if (!profile) throw new SsoProtocolError('sso_logout_invalid', 'The logout request has no subject.');
            return { kind: 'request', request: profile, relay_state: relay };
        }
        if (typeof body.SAMLResponse === 'string') {
            const { loggedOut } = await saml.validatePostResponseAsync({ SAMLResponse: body.SAMLResponse });
            if (!loggedOut) throw new SsoProtocolError('sso_logout_invalid', 'The identity provider did not confirm the logout.');
            return { kind: 'response', relay_state: relay };
        }
    } catch (error) {
        if (error instanceof SsoProtocolError) throw error;
        throw new SsoProtocolError('sso_logout_invalid', `The logout message could not be verified: ${String((error as Error)?.message ?? 'unknown error').slice(0, 200)}`);
    }
    throw new SsoProtocolError('sso_logout_invalid', 'No SAML logout message was sent.');
}

/** Signed LogoutResponse (Redirect binding) back to the IdP after an IdP-initiated logout. */
export function samlLogoutResponseUrl(settings: SamlSettings, sp: SamlSp, request: Profile, relayState: string | null, store: LogoutRequestStore) {
    return logoutClient(settings, sp, store).getLogoutResponseUrlAsync(request, relayState ?? '', {}, true);
}

/**
 * SP metadata XML for the IdP: entity ID, ACS (HTTP-POST), single logout service (HTTP-Redirect and HTTP-POST) and the SP
 * signing certificate (AuthnRequests and logout messages are signed with it).
 */
export function samlMetadata(sp: SamlSp) {
    const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const cert = sp.certificate?.replace(/-----(BEGIN|END) CERTIFICATE-----|\s+/g, '') ?? null;
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" entityID="${esc(sp.entity_id)}">`,
        `  <SPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol" AuthnRequestsSigned="${cert ? 'true' : 'false'}" WantAssertionsSigned="true">`,
        ...(cert ? [`    <KeyDescriptor use="signing"><ds:KeyInfo><ds:X509Data><ds:X509Certificate>${cert}</ds:X509Certificate></ds:X509Data></ds:KeyInfo></KeyDescriptor>`] : []),
        `    <SingleLogoutService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="${esc(sp.slo_url)}"/>`,
        `    <SingleLogoutService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${esc(sp.slo_url)}"/>`,
        `    <AssertionConsumerService index="1" isDefault="true" Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${esc(sp.acs_url)}"/>`,
        '  </SPSSODescriptor>',
        '</EntityDescriptor>',
        '',
    ].join('\n');
}

function stripEmpty(mapping?: SsoAttributeMapping): SsoAttributeMapping {
    return Object.fromEntries(Object.entries(mapping ?? {}).filter(([, v]) => typeof v === 'string' && v.trim())) as SsoAttributeMapping;
}
