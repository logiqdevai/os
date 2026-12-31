import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { CrmActivitiesService } from './activities.service';
import { ActivityQuery, ActivityQuerySchema, CompleteActivityDto, CreateActivityDto, UpdateActivityDto } from './dto/activity.dto';

@ApiTags('CRM · Activities')
@ApiBearerAuth()
@Controller('crm/activities')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmActivitiesController {
    constructor(private readonly activities: CrmActivitiesService) { }

    @Get()
    @RequirePermission('crm.activities.read')
    @ApiOperation({
        summary: 'List activities',
        description: [
            'Returns a paginated list of calls, meetings, emails, follow-ups and reminders, newest first by default.',
            '',
            '- `due` narrows to planned work: `overdue` (due before now), `today`, `upcoming` (due from now on) or `open` (every planned activity). With any `due` value except `overdue`, results are sorted by `starts_at` ascending.',
            '- `owner` accepts `me`, `unassigned` or a membership ID.',
            '- `contact_id` matches activities linked to the contact directly or listing it as a participant.',
            '- `from` / `to` bound `starts_at`; `search` matches title and description.',
            '- `order_by` accepts `starts_at`, `created_at`, `completed_at` or `priority`.',
            '',
            'Each item includes its owner, company, deal, lead, contact and participants, plus a computed `is_overdue` flag. Without an organization-wide `crm.activities.read` scope you only see activities you own or that belong to deals, companies or leads in your scope.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ActivityQuerySchema)) query: ActivityQuery) {
        return this.activities.findAll(ctx, query);
    }

    @Get('summary')
    @RequirePermission('crm.activities.read')
    @ApiOperation({
        summary: 'Get my activity counts',
        description: 'Returns counts of the planned activities you own: `open` (all planned), `overdue` (due before now) and `today` (due today). Useful for badges and dashboards.',
    })
    summary(@CurrentOrg() ctx: OrgContext) {
        return this.activities.summary(ctx);
    }

    @Get(':id')
    @RequirePermission('crm.activities.read')
    @ApiOperation({
        summary: 'Get an activity',
        description: 'Returns one activity with its owner, linked company, deal, lead and contact, and its participants. Answers `404` `activity_not_found` when it does not exist or is outside your scope.',
    })
    @ApiParam({ name: 'id', description: 'ID of the activity (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.activities.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('crm.activities.create')
    @ApiOperation({
        summary: 'Create an activity',
        description: [
            'Schedules a future activity (status `PLANNED`, the default) or logs one that already happened (status `COMPLETED`). Link it to any of a company, contact, lead and deal; when a deal or contact is given without `company_id`, the activity inherits their company.',
            '',
            'The activity is owned by `owner_membership_id`, or by you when omitted. Internal participants and contact participants are added from `participant_membership_ids` and `participant_contact_ids`.',
            '',
            'Logging a completed activity updates `last_activity_at` on the linked records. The API records an audit event and publishes `crm.activity.created` (or `crm.activity.logged` for completed ones) to webhooks and automations.',
            '',
            '**Errors.** `404` `reference_not_found` when a linked lead or deal does not exist; `400` `invalid_dates` when `ends_at` is before `starts_at`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateActivityDto) {
        return this.activities.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('crm.activities.update')
    @ApiOperation({
        summary: 'Update an activity',
        description: [
            'Updates the fields you send. Setting `status` to `COMPLETED` stamps `completed_at`, updates `last_activity_at` on the linked records and publishes `crm.activity.completed`; setting any other status clears `completed_at`.',
            '',
            'Sending `participant_membership_ids` or `participant_contact_ids` replaces that list of participants; the other list is kept. Every change is audited and publishes `crm.activity.updated` (or `crm.activity.completed`).',
            '',
            '**Errors.** `404` `activity_not_found` outside your `crm.activities.update` scope; `404` `reference_not_found`; `400` `invalid_dates`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the activity (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateActivityDto) {
        return this.activities.update(ctx, id, dto);
    }

    @Post(':id/complete')
    @RequirePermission('crm.activities.update')
    @ApiOperation({
        summary: 'Complete an activity',
        description: 'Marks a planned activity as `COMPLETED`, optionally recording an `outcome`. Stamps `completed_at`, updates `last_activity_at` on the linked records, records an audit event and publishes `crm.activity.completed`. Answers `409` `activity_completed` when the activity is already completed.',
    })
    @ApiParam({ name: 'id', description: 'ID of the activity (UUID).' })
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CompleteActivityDto) {
        return this.activities.complete(ctx, id, dto.outcome);
    }

    @Delete(':id')
    @RequirePermission('crm.activities.delete')
    @ApiOperation({
        summary: 'Delete an activity',
        description: "Moves the activity to the CRM trash and returns `{ id, trashed, purge_at }`. It can be restored from the trash until `purge_at` (the organization's retention period), but not while the deal, lead, contact or company it belongs to is itself in the trash. Records an audit event and publishes `crm.activity.trashed`.",
    })
    @ApiParam({ name: 'id', description: 'ID of the activity (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.activities.remove(ctx, id);
    }
}
