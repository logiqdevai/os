import { CalendarItem } from './interfaces/calendar-source.interface';
import { isoDate } from '@/shared/utils/dates/date.utils';

export const DEFAULT_REMINDER_MINUTES = 15;
export const ITEM_CAP = 500;

export function timedItem(source: string, id: string, v: Omit<CalendarItem, 'key' | 'source' | 'source_id' | 'all_day' | 'start_date' | 'end_date' | 'starts_at' | 'ends_at'> & { starts_at: Date; ends_at: Date }): CalendarItem {
    return { ...v, key: `${source}:${id}`, source, source_id: id, all_day: false, starts_at: v.starts_at.toISOString(), ends_at: v.ends_at.toISOString(), start_date: null, end_date: null };
}

export function dateItem(source: string, id: string, v: Omit<CalendarItem, 'key' | 'source' | 'source_id' | 'all_day' | 'start_date' | 'end_date' | 'starts_at' | 'ends_at'> & { start: Date; end?: Date | null }): CalendarItem {
    const { start, end, ...rest } = v;
    return { ...rest, key: `${source}:${id}`, source, source_id: id, all_day: true, starts_at: null, ends_at: null, start_date: isoDate(start), end_date: isoDate(end ?? start) };
}
