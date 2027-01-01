export interface OrgMail {
    to: string;
    subject: string;
    html?: string | null;
    text?: string | null;
    /** Display name used when the connection's from address has none (e.g. the organization name). */
    from_name?: string | null;
    reply_to?: string | null;
}
