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
    /** IdP single logout endpoint (HTTP-Redirect). Without it sign-out ends only the Logiqdev session. */
    slo_url?: string;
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
