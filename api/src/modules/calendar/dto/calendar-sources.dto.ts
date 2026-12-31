import { z } from 'zod';

/** GET /calendar/items — items of calendar sources (reminders group and the dates added to my calendar) in [from, to). */
export const CalendarItemsQuerySchema = z.object({
    from: z.string().datetime({ offset: true }).meta({ description: 'Start of the range (ISO 8601 with offset), inclusive.', example: '2027-01-04T00:00:00Z' }),
    to: z.string().datetime({ offset: true }).meta({ description: 'End of the range (ISO 8601 with offset), exclusive. At most 120 days after `from`.', example: '2027-02-01T00:00:00Z' }),
    /** Subset of source keys (GET /calendar/sources). Omitted: every source on my calendar; empty (`sources=`): none. */
    sources: z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.string().max(60)).max(50)).optional().meta({ description: 'Comma-separated source keys to read. Left out: every source on your calendar; empty: none.', example: 'crm_follow_ups,task_due' }),
});
export type CalendarItemsQuery = z.infer<typeof CalendarItemsQuerySchema>;
