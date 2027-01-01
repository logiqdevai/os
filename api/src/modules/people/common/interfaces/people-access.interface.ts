export interface DayInfo {
    date: Date;
    /** Expected working hours that day from the schedule (0 on weekends / days off). */
    hours: number;
    holiday: { name: string; half: boolean } | null;
}
