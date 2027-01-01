export interface PortalRequester {
    user_id: string;
    customer_id: string;
    name: string | null;
    email: string;
    /** The Client portal inbox and channel the request lands in (PortalInboxService). */
    inbox_id: string;
    channel_id: string;
}
