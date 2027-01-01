export interface Interval {
    start: Date;
    end: Date;
}

export interface ScheduleLike {
    timezone: string;
    rules: { weekday: number; start_time: string; end_time: string }[];
    overrides: { date: Date; kind: 'UNAVAILABLE' | 'AVAILABLE'; start_time: string | null; end_time: string | null }[];
    /** Remove company / branch holidays (10 People) from availability. Default true. */
    honor_holidays?: boolean;
    /** Remove the member's approved leave (10 People) from availability. Default true. */
    honor_leave?: boolean;
}

/** Part of a day that is off: the whole day, or its first / second half (split at 12:00). */
export type DayOffPart = 'FULL_DAY' | 'FIRST_HALF' | 'SECOND_HALF';
