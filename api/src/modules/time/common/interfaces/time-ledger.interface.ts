import { TimeEntrySource, TimeNonBillableCategory } from 'generated/prisma';

export interface EntryInput {
    membership_id: string;
    date: string | Date;
    start_at?: string | Date | null;
    end_at?: string | Date | null;
    duration_minutes?: number | null;
    project_id?: string | null;
    task_id?: string | null;
    ticket_id?: string | null;
    activity_type_id?: string | null;
    description?: string | null;
    is_billable?: boolean;
    billable_override_reason?: string | null;
    non_billable_category?: TimeNonBillableCategory | null;
    source?: TimeEntrySource;
}
