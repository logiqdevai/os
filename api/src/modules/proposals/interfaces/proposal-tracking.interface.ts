/** Engagement stored on a VIEWED ProposalEvent (merged by the public page's beacons). */
export interface ViewEngagement {
    time_on_page_seconds?: number;
    sections?: Record<string, number>;
    session_id?: string;
}
