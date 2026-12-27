import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import type { SsoProtocol } from "@/features/admin/sso/interfaces/sso.interfaces";

/** SsoProtocol (01 §69). */
export const SsoProtocolFormOptions: DropdownOption<SsoProtocol>[] = [
    { id: "SAML", label: "SAML 2.0" },
    { id: "OIDC", label: "OpenID Connect" },
];

/** Readiness shown on a provider: derived from status, tested and enabled. */
export type SsoReadiness = "enabled" | "tested" | "untested" | "incomplete";
export const SsoReadinessOptions: DropdownOption<SsoReadiness>[] = [
    { id: "enabled", label: "Enabled" },
    { id: "tested", label: "Tested · off" },
    { id: "untested", label: "Configured · not tested" },
    { id: "incomplete", label: "Incomplete" },
];

/** Expiry of a new SCIM token (01 §68): `id` is the number of days, "never" = no expiry. */
export const ScimTokenExpiryOptions: DropdownOption<string>[] = [
    { id: "never", label: "Never" },
    { id: "90", label: "In 90 days" },
    { id: "365", label: "In 1 year" },
];
