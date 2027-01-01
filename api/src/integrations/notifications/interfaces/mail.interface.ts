/** Platform system email (ResendAdapter). The HTML comes from the shared layout (shared/email/email-layout.ts). */
export interface CreateEmail {
    to: string;
    subject: string;
    html: string;
    text?: string;
    from?: string;
    cc?: string[];
    bcc?: string[];
    replyTo?: string;
    headers?: Record<string, string>;
}
