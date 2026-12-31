import { z } from 'zod';
import { InvitationPolicy, MfaPolicy } from 'generated/prisma';

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/([0-9]|[12]\d|3[0-2]))?$/;
const DOMAIN = /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const list = <T extends z.ZodTypeAny>(item: T, max = 100) => z.array(item).max(max);

/**
 * PATCH /security-policy — partial update of OrganizationSecurityPolicy. Durations are minutes.
 * Same schema for REST and the MCP tool.
 */
export const UpdateSecurityPolicySchema = z
    .object({
        mfa_policy: z.nativeEnum(MfaPolicy).describe('Who must use two-step verification: `OPTIONAL` (nobody is forced), `REQUIRED_FOR_ADMINS` (members holding administration permissions), `REQUIRED_FOR_SENSITIVE_MODULES` (members holding any sensitive permission) or `REQUIRED_FOR_ALL`. Default `OPTIONAL`.'),
        portal_mfa_policy: z.nativeEnum(MfaPolicy).describe('Two-step verification requirement for customer portal users of this organization; any value other than `OPTIONAL` requires it. Default `OPTIONAL`.'),
        password_min_length: z.number().int().min(8, 'Passwords must be at least 8 characters').max(128).describe('Minimum password length, 8–128 characters. Default 10. A person in several organizations follows the strictest rules among them.'),
        password_require_symbols: z.boolean().describe('Require at least one character that is not a letter or digit. Default `false`.'),
        password_max_age_days: z.number().int().min(1).max(3650).nullable().describe('Days after which a password must be changed (1–3650), or `null` for no expiry. Default `null`.'),
        session_duration_minutes: z.number().int().min(15, 'Sessions must last at least 15 minutes').max(525600).meta({ description: 'Maximum lifetime of a sign-in session in minutes, from 15 to 525600 (one year). Applies to sessions started after the change. Default 43200 (30 days).', example: 43200 }),
        idle_timeout_minutes: z.number().int().min(5).max(10080).nullable().describe('Minutes of inactivity after which a session ends (5–10080), or `null` to never time out for inactivity. Default `null`.'),
        allowed_email_domains: list(z.string().trim().toLowerCase().regex(DOMAIN, 'Enter domains like agency.com')).meta({ description: 'Email domains the organization\'s members belong to, lower-cased; duplicates are removed. Used to restrict invitations when `restrict_invitations_to_domains` is on. Up to 100.', example: ['agency.com'] }),
        restrict_invitations_to_domains: z.boolean().describe('Only allow member invitations to emails on `allowed_email_domains`. Needs at least one allowed domain. Default `false`.'),
        allowed_ip_ranges: list(z.string().trim().regex(IPV4, 'Enter IPv4 addresses or CIDR ranges like 203.0.113.0/24')).meta({ description: 'IPv4 addresses or CIDR ranges allowed to sign in. An empty list allows every address. Must include your current address. Up to 100.', example: ['203.0.113.0/24'] }),
        allowed_countries: list(z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Use two-letter country codes (ISO 3166-1), e.g. GR'), 250).meta({ description: 'Country allow-list as ISO 3166-1 alpha-2 codes, upper-cased, up to 250. When set, sign-in (password, SSO, magic link) is refused from addresses outside these countries (`403 country_not_allowed`); the country comes from an offline IP lookup, and private or unknown addresses are refused. Empty allows every country.', example: ['GR', 'CY'] }),
        invitation_policy: z.nativeEnum(InvitationPolicy).describe('Who may send invitations: `PERMISSION_HOLDERS` (anyone holding the invitation permission, the default) or `ADMINS_ONLY` (only holders of `users.members.manage`).'),
        members_can_view_sessions: z.boolean().describe('Whether members may see and end their own sessions (`GET /auth/sessions`, `DELETE /auth/sessions/:id`). Default `true`. Sessions belong to the account, so `false` in any of a person\'s organizations answers `403` `sessions_hidden_by_policy` for them.'),
        sso_required: z.boolean().describe('Require members to sign in with SSO. Turning it on needs an enabled identity provider and a verified domain. Default `false`.'),
    })
    .partial()
    .strict();

export type UpdateSecurityPolicyInput = z.infer<typeof UpdateSecurityPolicySchema>;
