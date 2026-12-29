import type { SkipReason } from "./notification-admin.interfaces";
import type { NotificationChannel } from "./notifications.interfaces";

/** 14 §16 — `GET /notification-analytics` (counts and rates only; rates are percentages or null when nothing was sent). */
export interface NotificationAnalytics {
    from: string;
    to: string;
    totals: { notifications: number; recipients: number; read: number; read_rate: number | null; actioned: number; median_minutes_to_read: number | null };
    daily: { date: string; created: number; read: number }[];
    truncated: boolean;
    channels: {
        channel: NotificationChannel;
        planned: number;
        sent: number;
        failed: number;
        skipped: number;
        digested: number;
        pending: number;
        expired: number;
        opened: number;
        clicked: number;
        delivery_rate: number | null;
        open_rate: number | null;
        click_rate: number | null;
    }[];
    skip_reasons: { reason: SkipReason; count: number; by_channel: Partial<Record<NotificationChannel, number>> }[];
    event_types: { event_key: string; name: string; module: string; count: number; read: number; read_rate: number | null }[];
    modules: { module: string; count: number; read: number; read_rate: number | null }[];
}

export interface NotificationAnalyticsQuery {
    from?: string;
    to?: string;
    module?: string;
}
