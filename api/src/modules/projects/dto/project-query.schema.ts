import { z } from 'zod';
import { DeliverableStatus, ProjectHealth, ProjectIssueKind, ProjectItemStatus, ProjectPriority, ProjectStatusCategory, RiskStatus, Severity } from 'generated/prisma';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

const uuidOrMe = z.union([z.string().uuid(), z.literal('me')]);

export const ProjectQuerySchema = BaseListQuerySchema.extend({
    status_id: z.string().uuid().optional().describe('Only projects in this project status (UUID).'),
    status_category: csv(z.nativeEnum(ProjectStatusCategory)).meta({ description: 'Only projects whose status is in one of these categories. Comma-separated, e.g. `IN_PROGRESS,ON_HOLD`.', example: 'IN_PROGRESS,ON_HOLD' }),
    health: csv(z.nativeEnum(ProjectHealth)).meta({ description: 'Only projects with one of these health values. Comma-separated: `HEALTHY`, `AT_RISK`, `BLOCKED`, `CRITICAL`, `UNKNOWN`.', example: 'AT_RISK,CRITICAL' }),
    priority: csv(z.nativeEnum(ProjectPriority)).meta({ description: 'Only projects with one of these priorities. Comma-separated: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`.', example: 'CRITICAL,HIGH' }),
    type_id: z.string().uuid().optional().describe('Only projects of this project type (UUID).'),
    owner_id: uuidOrMe.optional().meta({ description: 'Only projects owned by this membership (UUID), or `me` for your own.', example: 'me' }),
    member_id: uuidOrMe.optional().meta({ description: 'Only projects where this membership (UUID) is an active member, or `me` for yourself.', example: 'me' }),
    company_id: z.string().uuid().optional().describe('Only projects for this customer (CRM company UUID).'),
    team_id: z.string().uuid().optional().describe('Only projects of this team (UUID).'),
    contact_id: z.string().uuid().optional().describe('Only projects where this CRM contact (UUID) is a stakeholder.'),
    tag_id: csv(z.string().uuid()).meta({ description: 'Only projects carrying one of these tags. Comma-separated tag IDs.' }),
    due: z.enum(['overdue', 'week', 'month', 'next_30_days', 'quarter', 'none']).optional().describe('Target completion date: `overdue` (in the past and the project is not completed), `week` / `month` / `quarter` (in the current calendar week, month or quarter, UTC), `next_30_days` (today to 30 days ahead) or `none` (no target date).'),
    target_from: dateString.optional().describe('Only projects whose target completion date is on or after this day (YYYY-MM-DD).'),
    target_to: dateString.optional().describe('Only projects whose target completion date is on or before this day (YYYY-MM-DD).'),
    start_from: dateString.optional().describe('Only projects whose planned start is on or after this day (YYYY-MM-DD).'),
    start_to: dateString.optional().describe('Only projects whose planned start is on or before this day (YYYY-MM-DD).'),
    favorites: boolish.describe('Set to `true` to return only projects you have starred.'),
    archived: boolish.describe('Set to `true` to return only archived projects. By default archived projects are excluded.'),
    /** COMPLETED / CANCELLED / ARCHIVED-category projects are hidden unless asked. */
    include_closed: boolish.describe('Set to `true` to include projects whose status category is completed, cancelled or archived. By default they are hidden, unless you filter by `status_id` or `status_category`.'),
});
export type ProjectQuery = z.infer<typeof ProjectQuerySchema>;

/** What happens to the project's tasks when it goes to the trash: trashed (and restored) with it (default), or kept without a project. */
export const DeleteProjectQuerySchema = z.object({
    tasks: z.enum(['delete', 'keep']).optional().default('delete').describe("What happens to the project's tasks: `delete` (default) moves them to the trash with the project and restores them with it; `keep` leaves them live without a project."),
});
export type DeleteProjectQuery = z.infer<typeof DeleteProjectQuerySchema>;

export const LookupQuerySchema = z.object({
    search: z.string().trim().optional().describe('Case-insensitive text to match. For project lookup: project name or code. For people: name or email.'),
    company_id: z.string().uuid().optional().describe('Only projects for this customer (CRM company UUID). Project lookup only.'),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20).describe('Maximum number of projects to return, 1 to 50. Default 20. Project lookup only.'),
});
export type LookupQuery = z.infer<typeof LookupQuerySchema>;

export const MilestoneQuerySchema = BaseListQuerySchema.extend({
    project_id: z.string().uuid().optional().describe('Only milestones of this project (UUID).'),
    status: csv(z.nativeEnum(ProjectItemStatus)).meta({ description: 'Only milestones with one of these statuses. Comma-separated: `PLANNED`, `IN_PROGRESS`, `AT_RISK`, `COMPLETED`, `CANCELLED`.', example: 'PLANNED,IN_PROGRESS' }),
    billing: boolish.describe('`true` for billing milestones only, `false` to exclude them.'),
    customer_visible: boolish.describe('`true` for milestones shown to the customer only, `false` for internal ones only.'),
    overdue: boolish.describe('Set to `true` for open milestones (planned, in progress or at risk) whose planned date is before today.'),
    from: z.string().optional().meta({ description: 'Only milestones planned on or after this date (`YYYY-MM-DD`).', example: '2026-12-01' }),
    to: z.string().optional().meta({ description: 'Only milestones planned on or before this date (`YYYY-MM-DD`).', example: '2026-12-31' }),
});
export type MilestoneQuery = z.infer<typeof MilestoneQuerySchema>;

export const RaidQuerySchema = BaseListQuerySchema.extend({
    kind: z.enum(['risks', 'issues', 'decisions', 'dependencies']).optional().default('risks').describe('Which register to list: `risks` (default), `issues`, `decisions` or `dependencies`.'),
    project_id: z.string().uuid().optional().describe('Only items of this project (UUID).'),
    severity: csv(z.nativeEnum(Severity)).meta({ description: 'Risks and issues only: one or more severities, comma-separated (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`).', example: 'HIGH,CRITICAL' }),
    risk_status: csv(z.nativeEnum(RiskStatus)).meta({ description: 'Risks only: one or more statuses, comma-separated (`OPEN`, `MONITORING`, `MITIGATED`, `ACCEPTED`, `RESOLVED`, `CLOSED`). Takes precedence over `open`.', example: 'OPEN,MONITORING' }),
    issue_kind: z.nativeEnum(ProjectIssueKind).optional().describe('Issues only: `ISSUE` or `BLOCKER`.'),
    owner_id: uuidOrMe.optional().meta({ description: 'Only items owned by this membership (UUID), or `me`. Not applied to decisions.', example: 'me' }),
    /** Only open items (risks not resolved/closed, issues not resolved/closed/cancelled). */
    open: boolish.describe('Set to `true` for open items only: risks `OPEN` or `MONITORING`, issues `OPEN` or `IN_PROGRESS`, dependencies `OPEN`. Not applied to decisions.'),
});
export type RaidQuery = z.infer<typeof RaidQuerySchema>;

export const WorkloadQuerySchema = z.object({
    from: z.string().optional().meta({ description: 'Start of the period (`YYYY-MM-DD`). Default today.', example: '2026-12-01' }),
    to: z.string().optional().meta({ description: 'End of the period (`YYYY-MM-DD`). Default 27 days after `from`.', example: '2026-12-28' }),
    team_id: z.string().uuid().optional().describe('Only people who are current members of this team (UUID).'),
    project_id: z.string().uuid().optional().describe('Only allocations and memberships on this project (UUID).'),
});
export type WorkloadQuery = z.infer<typeof WorkloadQuerySchema>;

export const DeliverableQuerySchema = z.object({
    status: csv(z.nativeEnum(DeliverableStatus)),
});
