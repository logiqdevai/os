import { z } from 'zod';
import { TimeSuggestionStatus } from 'generated/prisma';

export const BulkSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(100).describe('IDs of the suggestions to accept as proposed (1–100).') });

export const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const SuggestionQuerySchema = z.object({
    status: z.nativeEnum(TimeSuggestionStatus).optional().default(TimeSuggestionStatus.PENDING).describe('Which suggestions to list: `PENDING` (default), `ACCEPTED`, `DISMISSED` or `EXPIRED`.'),
    from: z.string().regex(DATE).optional().meta({ description: 'Only suggestions for days on or after this date (`YYYY-MM-DD`).', example: '2026-11-01' }),
    to: z.string().regex(DATE).optional().meta({ description: 'Only suggestions for days on or before this date (`YYYY-MM-DD`).', example: '2026-11-14' }),
});

export type SuggestionQuery = z.infer<typeof SuggestionQuerySchema>;

export const GenerateSuggestionsSchema = z.object({
    from: z.string().regex(DATE).optional().meta({ description: 'First day to scan (`YYYY-MM-DD`). Defaults to 13 days before `to`.', example: '2026-11-01' }),
    to: z.string().regex(DATE).optional().meta({ description: 'Last day to scan (`YYYY-MM-DD`, inclusive). Defaults to today (UTC).', example: '2026-11-14' }),
});

export const AcceptSuggestionSchema = z.object({
    duration_minutes: z.number().int().min(1).max(1440).optional().describe('Minutes to log instead of the suggested duration (1–1440).'),
    date: z.string().regex(DATE).optional().meta({ description: 'Day to log the time on instead of the suggested day (`YYYY-MM-DD`).', example: '2026-11-11' }),
    project_id: z.string().uuid().nullable().optional().describe('Project instead of the suggested one; `null` for internal time.'),
    task_id: z.string().uuid().nullable().optional().describe('Task instead of the suggested one; `null` for none.'),
    activity_type_id: z.string().uuid().nullable().optional().describe('Activity type for the entry; `null` for none.'),
    description: z.string().max(2000).nullable().optional().describe('Description instead of the suggested one (up to 2,000 characters).'),
    is_billable: z.boolean().optional().describe('Billability; omit to use the usual default (activity type, project, organization).'),
});

export type AcceptSuggestion = z.infer<typeof AcceptSuggestionSchema>;
