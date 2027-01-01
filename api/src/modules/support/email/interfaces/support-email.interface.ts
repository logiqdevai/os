/** Normalized inbound email (generic JSON format, or mapped from a Resend `email.received` webhook). */
export interface InboundEmail {
    from: string;
    to: string[];
    subject?: string | null;
    text?: string | null;
    html?: string | null;
    message_id?: string | null;
    in_reply_to?: string | null;
    references?: string | string[] | null;
    /** Every address the email was delivered to (To, Cc and forwarding headers), for matching the channel address. */
    recipients?: string[];
    /** Cc header addresses: kept on the conversation so agent replies copy them. */
    cc?: string[];
}

export interface InboundRequest {
    raw_body: string;
    headers: Record<string, string | undefined>;
    ip?: string | null;
    user_agent?: string | null;
}
