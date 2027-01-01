export interface QuietHoursSettings {
    dnd_enabled: boolean;
    dnd_start_time: string | null;
    dnd_end_time: string | null;
    /** 0 = Sunday … 6 = Saturday; empty = every day. */
    dnd_weekdays: number[];
    dnd_until: Date | null;
}
