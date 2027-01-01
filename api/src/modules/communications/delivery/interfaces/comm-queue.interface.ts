export interface SendJobData { message_id: string }

export interface CampaignJobData { campaign_id: string }

/** What decides when a message may be sent: the later of its scheduled time and its next attempt (retry backoff or campaign throttling). */
export interface MessageDue {
    id: string;
    attempt_count: number;
    scheduled_at: Date | null;
    next_attempt_at: Date | null;
}
