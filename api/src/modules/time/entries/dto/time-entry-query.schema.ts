import { z } from 'zod';
import { TimeEntrySource, TimeEntryStatus } from 'generated/prisma';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const TimeEntryQuerySchema = BaseListQuerySchema.extend({
    scope: z.enum(['mine', 'team', 'all']).optional().describe('Whose entries to list: `mine`, `team` or `all`. Capped at the widest read permission you hold; defaults to that widest scope.'),
    from: z.string().regex(DATE).optional().meta({ description: 'Only entries on or after this date (`YYYY-MM-DD`, inclusive).', example: '2026-11-01' }),
    to: z.string().regex(DATE).optional().meta({ description: 'Only entries on or before this date (`YYYY-MM-DD`, inclusive).', example: '2026-11-30' }),
    membership_id: z.string().uuid().optional().describe('Only entries of this member (membership ID). Still limited to your scope.'),
    project_id: z.string().uuid().optional().describe('Only entries on this project.'),
    task_id: z.string().uuid().optional().describe('Only entries on this task.'),
    ticket_id: z.string().uuid().optional().describe('Only entries on this support ticket.'),
    activity_type_id: z.string().uuid().optional().describe('Only entries with this activity type.'),
    timesheet_id: z.string().uuid().optional().describe('Only entries on this timesheet.'),
    status: csv(z.nativeEnum(TimeEntryStatus)).meta({ description: 'Only entries in these statuses, comma-separated.', example: 'DRAFT,REJECTED' }),
    source: z.nativeEnum(TimeEntrySource).optional().describe('Only entries created this way: `MANUAL`, `TIMER`, `CALENDAR` (accepted calendar suggestion), `IMPORTED` (CSV import) or `GENERATED` (accepted task-activity suggestion).'),
    billable: boolish.describe('`true` for billable entries only, `false` for non-billable only.'),
    invoiced: boolish.describe('`true` for entries already on an invoice, `false` for entries not invoiced yet.'),
    no_project: boolish.describe('`true` for internal entries without a project.'),
});

export type TimeEntryQuery = z.infer<typeof TimeEntryQuerySchema>;
