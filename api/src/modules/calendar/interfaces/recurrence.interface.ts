/**
 * Small RFC 5545 RRULE subset (19 §3): FREQ=DAILY|WEEKLY|MONTHLY, INTERVAL, COUNT, UNTIL, BYDAY (weekly).
 * Expansion runs in the event's IANA zone so wall-clock times survive DST changes.
 */
export type RecurrenceFreq = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface RecurrenceInput {
    freq: RecurrenceFreq;
    interval?: number;
    count?: number | null;
    until?: string | Date | null;
    /** 0 = Sunday … 6 = Saturday (weekly only). */
    byday?: number[] | null;
}

export interface ParsedRule {
    freq: RecurrenceFreq;
    interval: number;
    count: number | null;
    until: Date | null;
    byday: number[];
}

export interface Occurrence {
    start: Date;
    end: Date;
}
