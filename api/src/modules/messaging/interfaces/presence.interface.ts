import { MessagingPresenceState } from 'generated/prisma';

export interface PresenceView {
    membership_id: string;
    state: MessagingPresenceState;
    status_text: string | null;
    status_emoji: string | null;
    last_seen_at: Date | null;
}
