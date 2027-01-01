/**
 * Email providers an organization connects in Admin → Integrations (category EMAIL): Resend, SendGrid and SMTP.
 * Provider-agnostic sending used by the delivery layer (communications CommProviderService); the verifier uses `verifySmtp`.
 * Secrets arrive decrypted for the duration of the call only: never log or return them.
 */
export type EmailProviderKind = 'RESEND' | 'SENDGRID' | 'SMTP';

export interface EmailConnectionSettings {
    provider: EmailProviderKind;
    secrets: Record<string, string>;
    config: Record<string, string>;
}

export interface OutgoingEmail {
    from: string;
    to: string;
    /** Copied recipients (plain addresses). */
    cc?: string[];
    subject: string;
    html?: string | null;
    text?: string | null;
    reply_to?: string | null;
    headers?: Record<string, string>;
    tags?: { name: string; value: string }[];
}
