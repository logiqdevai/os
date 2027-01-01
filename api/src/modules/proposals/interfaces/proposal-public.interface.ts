export interface PublicRequestMeta {
    ip?: string | null;
    user_agent?: string | null;
    /** Verified access id for EMAIL_VERIFIED links (header X-Proposal-Access). */
    access?: string | null;
}
