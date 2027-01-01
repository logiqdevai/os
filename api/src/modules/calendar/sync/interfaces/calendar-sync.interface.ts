import { Prisma } from 'generated/prisma';
import { RemoteEventInput } from '../providers/interfaces/provider.interface';

export type SyncTrigger = 'full' | 'webhook' | 'incremental';

export interface CalendarSyncJobData {
    connection_id: string;
    /** Also read provider changes (polls, webhooks, Sync now); app changes only push. */
    pull: boolean;
    /** full = first sync / Sync now (re-discovers calendars); webhook = Composio notification; incremental = app change or poll. */
    trigger: SyncTrigger;
}

export type LocalEvent = Prisma.CalendarEventGetPayload<{ include: { reminders: true; attendees: { select: { membership_id: true; response: true } } } }>;

export interface Desired { source: string; id: string; updated_at: Date; input: Omit<RemoteEventInput, 'app_ref'>; event?: LocalEvent }

export interface Counters { pulled: number; pushed: number; deleted: number; conflicts: number; errors: string[] }
