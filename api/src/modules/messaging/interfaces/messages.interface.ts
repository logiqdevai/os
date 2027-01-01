export interface MessageMeta {
    pending_mentions?: { membership_ids: string[]; broadcast: boolean };
    failure_reason?: string;
    forwarded?: { author_name: string; author_membership_id: string | null; channel_label: string | null; sent_at: string };
}
