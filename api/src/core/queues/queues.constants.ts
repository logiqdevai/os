export const BULL_BOARD_ADAPTER = 'BULL_BOARD_ADAPTER';

/** 11 Communication Center: one job per outbound CommMessage send (first send of scheduled / campaign messages, and every retry). */
export const COMM_MESSAGES_QUEUE = 'comm-messages';
/** 11 Communication Center: campaign steps (start a run, release the A/B winner, finalize) and the reconciliation sweep. */
export const COMM_CAMPAIGNS_QUEUE = 'comm-campaigns';

/** 19 Calendar: Google / Microsoft sync of one connection per job (debounced, never two at once per connection) and the 1-minute poll. */
export const CALENDAR_SYNC_QUEUE = 'calendar-sync';

/** 01 §149: copy the chosen categories of an existing organization into a new one (one job per new organization). */
export const ORGANIZATION_COPY_QUEUE = 'organization-copy';
/** Deletes the stored files of a removed organization (01 §103). */
export const ORGANIZATION_FILES_PURGE_QUEUE = 'organization-files-purge';

/** Every queue of the app, registered once here so producers, workers and Bull Board share them. */
export const QUEUE_NAMES = [COMM_MESSAGES_QUEUE, COMM_CAMPAIGNS_QUEUE, CALENDAR_SYNC_QUEUE, ORGANIZATION_COPY_QUEUE, ORGANIZATION_FILES_PURGE_QUEUE] as const;
