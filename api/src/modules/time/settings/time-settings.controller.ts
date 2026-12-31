import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { TimeSettingsService } from './time-settings.service';
import { TimeLookupsService } from '../common/time-lookups.service';
import { CreateActivityTypeDto, UpdateActivityTypeDto, UpdateProjectTimeSettingsDto, UpdateTimeSettingsDto } from './dto/time-settings.dto';
import { TIME_ANY_READ } from '../common/time-permissions';

const LookupQuerySchema = z.object({
    search: z.string().trim().optional().describe('Case-insensitive text to match (project name or code, task title, ticket subject or reference). Ignored by the members and activity types lists.'),
    project_id: z.string().uuid().optional().describe('For tasks and tickets: only those of this project (tickets without a project are included too).'),
    scope: z.enum(['mine', 'team', 'all']).optional().describe('For members: whose names to list, capped at your read permission. Default `all`.'),
    include_archived: z.enum(['true', 'false']).optional().describe('For activity types: `true` to include archived ones. Default `false`.'),
});
type LookupQuery = z.infer<typeof LookupQuerySchema>;

const ACTIVITY_TYPE_ID = { name: 'id', description: 'ID of the activity type (UUID).' };
const PROJECT_ID = { name: 'projectId', description: 'ID of the project (UUID).' };

@ApiTags('Time · Settings')
@ApiBearerAuth()
@Controller('time')
@UseGuards(JwtGuard, PermissionsGuard)
export class TimeSettingsController {
    constructor(
        private readonly settings: TimeSettingsService,
        private readonly lookups: TimeLookupsService,
    ) { }

    @Get('settings')
    @RequireAnyPermission(...TIME_ANY_READ, 'time.settings.manage')
    @ApiOperation({
        summary: 'Get time-tracking settings',
        description: [
            'Returns the organization\'s time-tracking settings, the rules every time entry is checked against. Created with defaults the first time it is read.',
            '',
            'Includes the timesheet period and `week_start`, approval (`require_approval`, `approver_policy`, `lock_on_approval`, `allow_self_approval`), billability defaults, rounding, minimum entry length and daily maximum, overlap and future-date rules, required fields, the edit window and lock date, timer limits, reminders, expected hours per week and utilization settings.',
        ].join('\n'),
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.settings.get(ctx);
    }

    @Patch('settings')
    @RequirePermission('time.settings.manage')
    @ApiOperation({
        summary: 'Update time-tracking settings',
        description: [
            'Changes any of the organization\'s time-tracking settings; fields you leave out keep their value. New rules apply to entries created or edited afterwards; existing entries are not re-validated.',
            '',
            'Setting `locked_before_date` locks all time before that day (entries there can no longer be created or edited, `409` `period_locked`) and records who set it and when; `null` removes the lock. `default_approver_membership_id` must be a member of the organization (`404` `membership_not_found`).',
            '',
            'Records the `time.settings.updated` audit event with the before and after values, and emits `time.settings.updated`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateTimeSettingsDto) {
        return this.settings.update(ctx, dto);
    }

    @Get('activity-types')
    @RequireAnyPermission(...TIME_ANY_READ, 'time.settings.manage')
    @ApiOperation({
        summary: 'List activity types',
        description: 'Returns the organization\'s activity types (such as Development, Design, Meeting) in display order, each with its colour, billable default and non-billable category. A default set is created the first time an organization lists them. Archived types are left out unless `include_archived=true`.',
    })
    activityTypes(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) q: LookupQuery) {
        return this.settings.listActivityTypes(ctx, q.include_archived === 'true');
    }

    @Post('activity-types')
    @RequirePermission('time.settings.manage')
    @ApiOperation({
        summary: 'Create an activity type',
        description: 'Adds an activity type. Its slug is derived from `name`; a type whose name gives the same slug answers `409` `activity_type_exists`. `default_billable` overrides the project and organization default for time with this activity (`null` inherits). Setting `is_default: true` marks it as the organization\'s default activity type and clears the flag on the others. Emits `time.activity_type.created`.',
    })
    createActivityType(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateActivityTypeDto) {
        return this.settings.createActivityType(ctx, dto);
    }

    @Patch('activity-types/:id')
    @RequirePermission('time.settings.manage')
    @ApiOperation({
        summary: 'Update an activity type',
        description: 'Changes an activity type; fields you leave out keep their value. The slug does not change when you rename it. `is_default: true` clears the flag on every other type. Changes apply to entries saved afterwards. Emits `time.activity_type.updated`.',
    })
    @ApiParam(ACTIVITY_TYPE_ID)
    updateActivityType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateActivityTypeDto) {
        return this.settings.updateActivityType(ctx, id, dto);
    }

    @Post('activity-types/:id/archive')
    @RequirePermission('time.settings.manage')
    @ApiOperation({
        summary: 'Archive an activity type',
        description: 'Hides an activity type from the activity type list (unless `include_archived=true`) and from CSV import matching; it loses its default flag. Existing entries keep it. Restore it any time. Emits `time.activity_type.archived`.',
    })
    @ApiParam(ACTIVITY_TYPE_ID)
    archiveActivityType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.settings.archiveActivityType(ctx, id);
    }

    @Post('activity-types/:id/restore')
    @RequirePermission('time.settings.manage')
    @ApiOperation({
        summary: 'Restore an activity type',
        description: 'Makes an archived activity type available again. It does not get its default flag back. Emits `time.activity_type.restored`.',
    })
    @ApiParam(ACTIVITY_TYPE_ID)
    restoreActivityType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.settings.archiveActivityType(ctx, id, true);
    }

    @Get('project-settings')
    @RequirePermission('time.settings.manage')
    @ApiOperation({
        summary: 'List project time settings',
        description: 'Returns up to 300 non-archived projects, by name, each with its time settings (`settings`, `null` when the project uses the organization defaults), its default activity type and approver, its `budget_hours` and the `logged_minutes` across all its time entries. `organization_default_billable` is included for reference. `search` matches project name or code.',
    })
    listProjectSettings(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) q: LookupQuery) {
        return this.settings.listProjectSettings(ctx, q.search);
    }

    @Get('project-settings/:projectId')
    @RequireAnyPermission('time.settings.manage', 'projects.projects.read')
    @ApiOperation({
        summary: 'Get project time settings',
        description: 'Returns a project\'s time settings (`null` when it uses the organization defaults) and `resolved_default_billable` with `resolved_from` (`project` or `organization`), so you can tell whether new time on the project starts as billable. An activity type default can still override it per entry.',
    })
    @ApiParam(PROJECT_ID)
    projectSettings(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.settings.getProjectSettings(ctx, projectId);
    }

    @Patch('project-settings/:projectId')
    @RequirePermission('time.settings.manage')
    @ApiOperation({
        summary: 'Update project time settings',
        description: [
            'Creates or changes a project\'s time settings; fields you leave out keep their value.',
            '',
            '- `time_tracking_enabled: false` blocks new time on the project and hides it from the project picker.',
            '- `members_only: true` lets only the project owner and active project members log time on it.',
            '- `require_task` makes a task or ticket mandatory.',
            '- `approver_membership_id` adds an approver for timesheets with time on this project.',
            '',
            'The approver must be a member (`404` `membership_not_found`) and the default activity type must exist (`404` `activity_type_not_found`). Records the `time.project_settings.updated` audit event and emits `time.project_settings.updated`.',
        ].join('\n'),
    })
    @ApiParam(PROJECT_ID)
    updateProjectSettings(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: UpdateProjectTimeSettingsDto) {
        return this.settings.updateProjectSettings(ctx, projectId, dto);
    }

    @Get('lookups/projects')
    @RequireAnyPermission('time.entries.create_own', 'time.entries.create_team', ...TIME_ANY_READ)
    @ApiOperation({
        summary: 'List projects to log time on',
        description: 'Returns up to 100 projects time can be logged against, by name: not archived or cancelled, time tracking enabled, and for members-only projects only when you own or belong to them. Each has its customer and the time defaults that matter for the entry form (`default_billable`, `require_task`, `default_activity_type_id`). `search` matches name or code.',
    })
    projects(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) q: LookupQuery) {
        return this.lookups.projects(ctx, q.search);
    }

    @Get('lookups/tasks')
    @RequireAnyPermission('time.entries.create_own', 'time.entries.create_team', ...TIME_ANY_READ)
    @ApiOperation({
        summary: 'List tasks to log time on',
        description: 'Returns up to 100 tasks that are not cancelled, open tasks first and then by most recently updated, each with its number, title, project and team key (to build keys such as `WEB-12`). Filter by `project_id`; `search` matches the title.',
    })
    tasks(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) q: LookupQuery) {
        return this.lookups.tasks(ctx, q.project_id, q.search);
    }

    @Get('lookups/tickets')
    @RequireAnyPermission('time.entries.create_own', 'time.entries.create_team', ...TIME_ANY_READ)
    @ApiOperation({
        summary: 'List tickets to log time on',
        description: 'Returns up to 100 support tickets, open ones first, that are neither archived nor merged into another ticket. With `support.tickets.read` you get the tickets within your Support scope; without it, only tickets assigned to you. With `project_id` you get that project\'s tickets plus tickets without a project. `search` matches subject or reference.',
    })
    tickets(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) q: LookupQuery) {
        return this.lookups.tickets(ctx, q.project_id, q.search);
    }

    @Get('lookups/members')
    @RequireAnyPermission(...TIME_ANY_READ)
    @ApiOperation({
        summary: 'List members in your time scope',
        description: 'Returns up to 500 active internal members whose time you can see, sorted by first name, for member filters and "log time for" pickers. `scope` (`mine`, `team`, `all`; default `all`) is capped at your highest `time.entries.read_*` permission, so with `time.entries.read_own` you only get yourself.',
    })
    members(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) q: LookupQuery) {
        return this.lookups.members(ctx, q.scope ?? 'all');
    }
}
