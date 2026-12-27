import { z } from 'zod';

/** GET /calendar/items — items of calendar sources (reminders group and the dates added to my calendar) in [from, to). */
export const CalendarItemsQuerySchema = z.object({
    from: z.string().datetime({ offset: true }),
    to: z.string().datetime({ offset: true }),
    /** Subset of source keys (GET /calendar/sources). Omitted: every source on my calendar; empty (`sources=`): none. */
    sources: z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.string().max(60)).max(50)).optional(),
});
export type CalendarItemsQuery = z.infer<typeof CalendarItemsQuerySchema>;
