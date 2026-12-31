import { z } from 'zod';

export const HealthQuerySchema = z
    .object({
        postgres: z
            .string()
            .optional()
            .transform((value) => value === 'true' || value === '1')
            .describe('Set to `true` or `1` to check the Postgres database instead of the API process.'),
        redis: z
            .string()
            .optional()
            .transform((value) => value === 'true' || value === '1')
            .describe('Set to `true` or `1` to check Redis instead of the API process.'),
    })
    .superRefine((data, context) => {
        if (data.postgres && data.redis) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                message:
                    'Only one health check query parameter can be provided at a time',
            });
        }
    });

export type HealthQueryType = z.infer<typeof HealthQuerySchema>;
