import { SupportCallDirection, SupportChannelType, SupportMessageKind } from 'generated/prisma';

export interface AddMessageInput {
    kind: SupportMessageKind;
    body: string;
    author_membership_id?: string | null;
    author_user_id?: string | null;
    author_name?: string | null;
    author_email?: string | null;
    mentions?: string[];
    canned_response_id?: string | null;
    channel_type?: SupportChannelType | null;
    /** AI_AGENT only: false for notices (e.g. "passing you to the team") that must not count as a response for SLA / metrics. */
    counts_as_response?: boolean;
    /** A logged phone call: recorded, never delivered (INBOUND with kind CUSTOMER, OUTBOUND with kind AGENT). */
    call?: { direction: SupportCallDirection; duration_seconds?: number | null };
    /** The inbox's automatic reply (kind AGENT, counts_as_response false): delivered like a reply, never a response for SLA or the AI agent. */
    auto_reply?: boolean;
}
