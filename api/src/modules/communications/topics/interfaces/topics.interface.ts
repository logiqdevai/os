export interface PreferenceCenterView {
    organization_name: string;
    address: string;
    channel: string;
    unsubscribed: boolean;
    topics: { id: string; name: string; description: string | null; subscribed: boolean }[];
}
