import type { Appearance } from "@/hooks/use-theme";

export interface SessionUser {
    id: string;
    email: string;
    role: string;
    first_name: string | null;
    last_name: string | null;
    display_name: string | null;
    /** Public URL of the uploaded photo (POST /auth/me/photo); null = initials. */
    profile_photo_url: string | null;
    /** Mobile number (E.164) for SMS notifications. */
    phone?: string | null;
    timezone: string | null;
    locale: string | null;
    default_organization_id: string | null;
    mfa_enabled?: boolean;
}

/** Why the organization requires MFA for this person (01 §74). */
export type MfaRequiredReason = "ALL" | "ADMIN" | "SENSITIVE" | "PORTAL";

export interface SessionMfa {
    enabled: boolean;
    required: boolean;
    required_reason: MfaRequiredReason | null;
    /** Required but not set up yet: the app shows only the enrolment screen. */
    enrollment_required: boolean;
}

export interface SessionOrganization {
    id: string;
    display_name: string;
    slug: string;
    logo_url: string | null;
    /** Logo for dark backgrounds (falls back to `logo_url`). */
    logo_dark_url: string | null;
    default_currency: string;
    default_timezone: string;
    /** ISO 3166-1 alpha-2; default country of new CRM records. */
    country: string | null;
    membership_id: string;
    job_title?: string | null;
    default_branch_id?: string | null;
}

export interface SessionBranch {
    id: string;
    name: string;
    is_headquarters: boolean;
}

export interface Session {
    user: SessionUser;
    mfa: SessionMfa;
    organizations: SessionOrganization[];
    active_organization: SessionOrganization | null;
    customer_memberships: { id: string; organization_id: string; customer_id: string; status: string }[];
    permissions: string[];
    modules: string[];
    branches: SessionBranch[];
    /** 01 §127 — own appearance in the active organization (defaults when no row / no organization). */
    appearance: Appearance & { organization_id: string | null };
    /** 01 §127 — own preferences; follow the user across devices and organizations. */
    preferences: UserPreferences;
}

export interface UserPreferences {
    /** Sidebar favorites: ordered in-app paths of context-panel nav items (e.g. "/crm/deals"). */
    nav_favorites: string[];
    /** Favorite apps of the main rail: ordered app ids (e.g. "crm"), shown in a Favorites group at the top of the rail. */
    app_favorites: string[];
}

export interface AuthResponse {
    access_token: string;
    /** Seconds until the access token expires. */
    expires_in: number;
    session_id: string;
    user: SessionUser;
    password_change_required?: boolean;
    mfa_enrollment_required?: boolean;
    mfa_required_reason?: MfaRequiredReason | null;
    /** Only after signing in with a recovery code. */
    recovery_codes_remaining?: number | null;
}

/** First sign-in step for someone with MFA: no session yet, exchange the token at POST /auth/mfa/verify. */
export interface MfaChallenge {
    mfa_required: true;
    mfa_token: string;
    mfa_methods: string[];
    expires_in_seconds: number;
}

export type SignInResult = AuthResponse | MfaChallenge;

/** POST /auth/sso/discover — the email's verified domain has an enabled identity provider (01 §69). */
export type SsoDiscovery = { sso: false } | { sso: true; organization_name: string; start_url: string };

/** POST /auth/sso/exchange — same as a password sign-in, plus the in-app path to open. */
export type SsoExchangeResult = SignInResult & { next?: string | null };
export const isMfaChallenge = (r: SignInResult): r is MfaChallenge => "mfa_required" in r && r.mfa_required === true;

export interface MfaVerifyDto {
    mfa_token: string;
    code?: string;
    recovery_code?: string;
}

/** A current authenticator code or one recovery code (to regenerate codes or turn MFA off). */
export interface MfaFactorDto {
    code?: string;
    recovery_code?: string;
}

export interface MfaStatus {
    enabled: boolean;
    totp: { verified_at: string; last_used_at: string | null } | null;
    recovery_codes: { total: number; remaining: number };
    required: boolean;
    required_reason: MfaRequiredReason | null;
}

export interface TotpSetup {
    secret: string;
    otpauth_uri: string;
    issuer: string;
    account: string;
}

export interface SignInDto {
    email: string;
    password: string;
}

export interface SignUpDto {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    organization_name?: string;
    /** ISO 3166-1 alpha-2 of the new organization (seeds its tax rates). */
    country?: string;
    invitation_token?: string;
}

export interface CreateOrganizationDto {
    name: string;
    country?: string;
    /** 01 §149 — copy the chosen categories of an existing organization (in the background). */
    copy_from?: { organization_id: string; categories: string[] };
}

export interface InvitationPreview {
    email: string;
    status: string;
    expires_at: string;
    audience: string;
    /** The invited email already has an account: the invite page sends the person to sign in, otherwise to sign up. */
    has_account: boolean;
    organization: { display_name: string; logo_url: string | null };
    role: { name: string } | null;
    /** Customer portal invitations: the customer company (country from the matching contact, else the company). */
    customer: { name: string; country: string | null } | null;
    /** The CRM contact of that company with the invited email, when there is one: pre-fills the sign-up name. */
    invitee: { first_name: string; last_name: string | null } | null;
}

export interface UserSessionRow {
    id: string;
    browser: string | null;
    device: string | null;
    ip_address: string | null;
    last_activity_at: string;
    created_at: string;
    user_agent: string | null;
    current: boolean;
}

export interface UpdateProfileDto {
    first_name?: string;
    last_name?: string;
    display_name?: string;
    timezone?: string;
    locale?: string;
    language?: string;
    phone?: string | null;
}

/** Why a person deletes their account (01 §127); several can be picked, `OTHER` comes with free text. */
export type AccountDeletionReason =
    | "NOT_USING_ANYMORE"
    | "MISSING_FEATURES"
    | "TOO_EXPENSIVE"
    | "TOO_HARD_TO_USE"
    | "SWITCHING_TO_ANOTHER_TOOL"
    | "PRIVACY_CONCERNS"
    | "DUPLICATE_ACCOUNT"
    | "BUSINESS_CLOSED"
    | "OTHER";

/** GET /auth/me/deletion: what deleting the account does to each organization. */
export interface AccountDeletionPreview {
    email: string;
    requires_password: boolean;
    can_delete: boolean;
    organizations: { id: string; display_name: string; outcome: "removed" | "left" | "blocked"; other_members: number }[];
}

export interface DeleteAccountDto {
    reasons: AccountDeletionReason[];
    other_reason?: string | null;
    password?: string | null;
    confirm_email: string;
}
