import { CommBounceType, CommDeliveryEventType, CommProviderKind } from 'generated/prisma';

export type DailyField =
    | 'sent_count' | 'delivered_count' | 'opened_count' | 'unique_opened_count' | 'clicked_count' | 'unique_clicked_count'
    | 'replied_count' | 'bounced_count' | 'failed_count' | 'complained_count' | 'unsubscribed_count';

export interface DeliveryEventInput {
    type: CommDeliveryEventType;
    occurred_at?: Date;
    provider?: CommProviderKind | null;
    provider_event_id?: string | null;
    tracked_link_id?: string | null;
    url?: string | null;
    user_agent?: string | null;
    ip_address?: string | null;
    bounce_type?: CommBounceType | null;
    bounce_code?: string | null;
    reason?: string | null;
    payload?: Record<string, unknown> | null;
}
