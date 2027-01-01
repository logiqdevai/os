export enum OrganizationPurgeJob {
    /** Delete the stored files of one removed organization (right after removal). */
    FILES = 'files',
    /** Erase every removed organization whose `deletion_scheduled_at` has passed (repeats every hour). */
    SWEEP = 'sweep',
}
