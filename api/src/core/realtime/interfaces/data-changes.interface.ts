/** Organization topic event: records of these tables changed (committed). Carries no record data; reload through REST. */
export const DATA_CHANGED_EVENT = 'data.changed';

export interface DataChangedEvent {
    /** Database table names, e.g. `invitations`, `customer_portal_memberships`, `tasks`. */
    tables: string[];
}
