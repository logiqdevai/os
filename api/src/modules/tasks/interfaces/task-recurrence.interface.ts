
/** What the scheduled job carries between runs. */
export interface RecurrencePayload {
    task_id: string;
    rule: TaskRecurrenceRule;
    /** Copies created so far (for the "after N times" end). */
    generated: number;
    /** Who set the repetition: copies are created under their permissions (20 §4 run-as). */
    membership_id: string | null;
    service_account_id: string | null;
}

/** Normalized rule as stored in the job payload (defaults filled in). */
export interface TaskRecurrenceRule {
    frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY';
    interval: number;
    weekdays: number[];
    month_day: number;
    starts_on: string;
    ends_on: string | null;
    count: number | null;
    time: string;
    timezone: string;
}
