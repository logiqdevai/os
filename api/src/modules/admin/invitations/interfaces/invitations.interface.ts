export interface InvitationSendResult {
    email: string;
    status: 'invited' | 'already_member' | 'already_invited';
    invitation_id?: string;
    /** Present only when the email could not be sent, so the admin can copy the link. Shown once. */
    invite_url?: string;
    email_sent?: boolean;
    /** Why the email was not sent (e.g. no email provider connected in Admin → Integrations). */
    email_error?: string;
}
