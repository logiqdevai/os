import { SsoProtocol } from 'generated/prisma';
import { decryptJson } from '@/shared/utils/crypto/secret-box.utils';

/** Keys inside SsoConfiguration.config that hold write-only data. Never returned by the API. */
export const SECRET_CIPHERTEXT = 'secrets_ciphertext';
export const SECRET_HINTS = 'secret_hints';

export type StoredSsoConfig = Record<string, unknown> & { [SECRET_CIPHERTEXT]?: string; [SECRET_HINTS]?: Record<string, string> };

export interface SsoAttributeMapping {
    email?: string;
    first_name?: string;
    last_name?: string;
    groups?: string;
}

export interface SamlSettings {
    idp_entity_id: string;
    sso_url: string;
    certificate: string;
    metadata_url?: string;
    attribute_mapping?: SsoAttributeMapping;
}

export interface OidcSettings {
    issuer: string;
    client_id: string;
    discovery_url?: string;
    scopes?: string[];
    attribute_mapping?: SsoAttributeMapping;
}

/** Public settings of a stored configuration (the encrypted blob and the hints removed). */
export function publicSsoSettings(stored: StoredSsoConfig): Record<string, unknown> {
    const { [SECRET_CIPHERTEXT]: _c, [SECRET_HINTS]: _h, ...rest } = stored;
    return rest;
}

/** Decrypted write-only values (OIDC client secret). Only the sign-in handshake reads them; never logged or returned. */
export function readSsoSecrets(stored: StoredSsoConfig): Record<string, string> {
    return stored?.[SECRET_CIPHERTEXT] ? decryptJson(stored[SECRET_CIPHERTEXT] as string) : {};
}

/** JWT purpose of the short-lived token that starts an admin's test sign-in (POST /sso-configurations/:id/test). */
export const SSO_TEST_PURPOSE = 'sso_test_start';
export const SSO_TEST_TTL_SECONDS = 300;

const base = (apiUrl: string) => apiUrl.replace(/\/+$/, '');

/**
 * Service-provider values an admin gives to the identity provider (01 §69). Built from API_URL at request time, never
 * stored, so every environment shows its own URLs. The SP entity ID is per provider so one IdP tenant can hold
 * several of them.
 */
export function serviceProviderInfo(apiUrl: string, id: string, protocol: SsoProtocol) {
    const api = base(apiUrl);
    return protocol === SsoProtocol.SAML
        ? {
            entity_id: `urn:logiqdev:os:sso:${id}`,
            acs_url: `${api}/auth/sso/saml/${id}/acs`,
            metadata_url: `${api}/auth/sso/saml/${id}/metadata`,
            redirect_uri: null,
        }
        : {
            entity_id: null,
            acs_url: null,
            metadata_url: null,
            redirect_uri: `${api}/auth/sso/oidc/${id}/callback`,
        };
}
