import { z } from 'zod';

export const CalendarRangeSchema = z.object({
    from: z.string().datetime({ offset: true }).meta({ description: 'Start of the range (ISO 8601 with offset), inclusive.', example: '2027-01-04T00:00:00Z' }),
    to: z.string().datetime({ offset: true }).meta({ description: 'End of the range (ISO 8601 with offset), exclusive.', example: '2027-01-11T00:00:00Z' }),
});

export type CalendarRange = z.infer<typeof CalendarRangeSchema>;
