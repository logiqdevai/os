import { Calendar } from 'generated/prisma';

export type CalendarRole = 'FREE_BUSY' | 'READ' | 'WRITE' | 'MANAGE';

export interface AccessibleCalendar {
    calendar: Calendar;
    role: CalendarRole;
    /** Shown by default in the caller's grid (own, team, organization, explicitly shared). */
    subscribed: boolean;
}
