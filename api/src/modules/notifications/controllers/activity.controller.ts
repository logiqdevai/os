import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { ActivityService } from '../activity.service';
import { CurrentOrg, RequireOrgMember, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ActivityActorsQuery, ActivityActorsQuerySchema, ActivityQuery, ActivityQuerySchema, MyActivityQuery, MyActivityQuerySchema } from '../dto/activity-query.schema';

/** Activity feed (14 §7) — organization / project / customer scope; plus the caller's own recent actions. */
@ApiTags('Notifications · Activity')
@ApiBearerAuth()
@Controller('activity')
@UseGuards(JwtGuard, PermissionsGuard)
export class ActivityController {
    constructor(private readonly activity: ActivityService) { }

    @Get()
    @RequirePermission('notifications.activity.read')
    @ApiOperation({
        summary: 'List activity',
        description: [
            'Returns a page of the activity feed, newest first: what happened to business records across modules, written by the modules themselves. Each entry has its `summary`, event key, module, record, `channel` (app, REST API, MCP, assistant, automation or system), occurrence time and the resolved `actor`, `service_account`, `api_key` and `confirmed_by` member of a confirmed MCP call.',
            '',
            '`scope` is `organization` (default), `project` (requires `project_id`, else `400` `project_required`) or `customer` (requires `company_id`, else `400` `company_required`). Filter further by `module`, `actor_membership_id`, `entity_type`, `entity_id`, `channel` and a `from` / `to` range; `search` matches summary and record label.',
            '',
            'Entries you can reverse right now carry `undo: { label }`. **Visibility.** With `notifications.activity.read` below organization scope you see activity of your branches, projects and customers, plus your own actions.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ActivityQuerySchema)) query: ActivityQuery) {
        return this.activity.findAll(ctx, query);
    }

    @Get('mine')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List my recent activity',
        description: 'Returns a page of your own actions across the organization, newest first, with the same fields as the activity feed. Nobody else can read this list, and no permission is needed. Filter by `module`; `search` matches the summary. Service accounts get `403` `activity_requires_membership`.',
    })
    mine(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(MyActivityQuerySchema)) query: MyActivityQuery) {
        return this.activity.mine(ctx, query);
    }

    @Get('actors')
    @RequirePermission('notifications.activity.read')
    @ApiOperation({
        summary: 'List activity actors',
        description: 'Returns up to 50 members to filter the activity feed by (`actor_membership_id`), sorted by name, including suspended and offboarded members because the feed outlives them; invited members are left out. `search` matches display name, first and last name and email. Returns names and status only.',
    })
    actors(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ActivityActorsQuerySchema)) query: ActivityActorsQuery) {
        return this.activity.actors(ctx, query.search);
    }

    /** Gated twice: reading the feed here, and the inverse action's own permission inside (e.g. crm.companies.archive). */
    @Post(':id/undo')
    @ApiParam({ name: 'id', description: 'ID of the activity entry (UUID).' })
    @RequirePermission('notifications.activity.read')
    @ApiOperation({
        summary: 'Undo an activity',
        description: [
            'Reverses one activity entry through the module that owns the record, for example restoring an archived company or moving a deal back to its previous stage. You also need the permission of the reverse action (for example the archive permission of that record type).',
            '',
            'The module records its own audit event and activity for the reverse action, and an audit event links it to the entry that was undone. Returns `{ id, undone: true }`.',
            '',
            '**Errors.** `404` `activity_not_found`; `400` `activity_not_undoable` for entries with no safe reverse action; `403` `permission_denied` (the response names the missing `permission`); `409` `activity_undo_stale` when the record changed since.',
        ].join('\n'),
    })
    undo(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.activity.undo(ctx, id);
    }
}
