import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { AnnouncementsService } from '../announcements.service';
import { CurrentOrg, RequireOrgMember, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { AnnouncementQuery, AnnouncementQuerySchema, CreateAnnouncementDto, UpdateAnnouncementDto } from '../dto/announcement.dto';

export const ANNOUNCEMENT_ID = { name: 'id', description: 'ID of the announcement (UUID).' };

/** System announcements (14 §4). Managing needs notifications.announcements.manage*; any member reads and acknowledges their own. */
@ApiTags('Notifications · Announcements')
@ApiBearerAuth()
@Controller('announcements')
@UseGuards(JwtGuard, PermissionsGuard)
export class AnnouncementsController {
    constructor(private readonly announcements: AnnouncementsService) { }

    @Get('live')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List live announcements for me',
        description: 'Returns up to 50 live, unexpired announcements addressed to you (everyone, you directly, or one of your teams or branches), newest first, each with your `acknowledged_at` (or `null`). Any member can call it. Callers without a membership get an empty list.',
    })
    live(@CurrentOrg() ctx: OrgContext) {
        return this.announcements.live(ctx);
    }

    @Get()
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'List announcements',
        description: 'Returns a page of the organization\'s announcements in every status, newest first by default (`order_by` accepts `created_at`, `published_at` and `title`), with the author and the number of acknowledgements. Filter by `status`; `search` matches the title.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AnnouncementQuerySchema)) query: AnnouncementQuery) {
        return this.announcements.findAll(ctx, query);
    }

    @Get('audience-options')
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'List announcement audience options',
        description: 'Returns the choices for an announcement\'s `audience`: active `members` (up to 1,000, with name and email), active `teams` with their member count, and active `branches`.',
    })
    audienceOptions(@CurrentOrg() ctx: OrgContext) {
        return this.announcements.audienceOptions(ctx);
    }

    @Get(':id')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Get an announcement',
        description: 'Returns one announcement with its author, the latest 100 acknowledgements (member and time), the total acknowledgement count and `audience_size`: how many active members the audience covers right now. Answers `404` `announcement_not_found`.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Create an announcement',
        description: [
            'Saves an announcement as a `DRAFT`, or as `SCHEDULED` when `publish_at` is in the future; scheduled announcements are published automatically within a minute of that time. Pass `publish_now: true` to publish immediately instead (then the response is the published announcement with `recipients`).',
            '',
            '`audience` limits it to members, teams and branches; omit it (or send `null`) to address every active member. Records an audit event and publishes `notifications.announcement.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateAnnouncementDto) {
        return this.announcements.create(ctx, dto);
    }

    @Patch(':id')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Update an announcement',
        description: 'Changes a draft or scheduled announcement; omitted fields keep their value. The status is recalculated: `SCHEDULED` when `publish_at` is in the future, otherwise `DRAFT`. `publish_now: true` publishes it after saving. Answers `409` `announcement_not_editable` once it is live, expired or withdrawn. Records an audit event and publishes `notifications.announcement.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAnnouncementDto) {
        return this.announcements.update(ctx, id, dto);
    }

    @Delete(':id')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Delete an announcement',
        description: 'Permanently deletes a draft or scheduled announcement. Published announcements cannot be deleted (`409` `announcement_not_deletable`); withdraw them instead. Records an audit event and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.remove(ctx, id);
    }

    @Post(':id/publish')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Publish an announcement',
        description: [
            'Publishes a draft or scheduled announcement now: it becomes `LIVE` and every active member of the audience (expanded from teams and branches at this moment) gets an `announcement.published` notification. Delivery to email, push and SMS follows each member\'s preferences.',
            '',
            'With `requires_ack` the notification is mandatory, cannot be turned off and waits on each member until they acknowledge it. You count as acknowledged yourself. Returns the announcement with `recipients`, the number of notifications created.',
            '',
            'Answers `409` `announcement_already_published`. Records an audit event, publishes `notifications.announcement.published` and adds an entry to the activity feed.',
        ].join('\n'),
    })
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.publish(ctx, id);
    }

    @Post(':id/withdraw')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Withdraw an announcement',
        description: 'Withdraws a live or scheduled announcement: it moves to `WITHDRAWN`, its notifications disappear from every inbox and stop waiting on acknowledgement. Acknowledgements already given are kept. Answers `409` `announcement_not_live` otherwise. Records an audit event and publishes `notifications.announcement.withdrawn`.',
    })
    withdraw(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.withdraw(ctx, id);
    }

    @Post(':id/acknowledge')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Acknowledge an announcement',
        description: 'Records that you read a live announcement addressed to you. Idempotent: acknowledging again keeps the first time. Your inbox copy is marked read and no longer waits on you. Answers `404` `announcement_not_found` when it is not live or not addressed to you. Records an audit event and returns the acknowledgement.',
    })
    acknowledge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.acknowledge(ctx, id);
    }
}
