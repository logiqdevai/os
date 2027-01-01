export interface PortalInviteInput {
    company_id: string;
    /** One entry per person; role_id null/undefined = the client's (or portal's) default role. */
    invitees: { email: string; role_id?: string | null }[];
    message?: string | null;
    expires_in_days?: number;
}

export interface PortalInviteResult {
    email: string;
    status: 'invited' | 'already_member' | 'already_invited';
    invitation_id?: string;
    email_sent?: boolean;
    invite_url?: string;
    /** Why the email was not sent (e.g. no email provider connected in Admin → Integrations). */
    email_error?: string;
}
