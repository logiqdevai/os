import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { TeamsService } from './teams.service';
import { AddTeamMemberDto, CreateTeamDto, UpdateTeamDto } from './dto/create-team.dto';
import { TeamQuery, TeamQuerySchema } from './dto/team-query.schema';

/** REFERENCE CONTROLLER — routing only; guards JwtGuard → PermissionsGuard; one permission per endpoint. */
@ApiTags('Admin · Teams')
@ApiBearerAuth()
@Controller('teams')
@UseGuards(JwtGuard, PermissionsGuard)
export class TeamsController {
    constructor(private readonly teams: TeamsService) { }

    @Get()
    @RequirePermission('organizations.teams.read')
    @ApiOperation({
        summary: 'List teams',
        description: [
            'Lists the active teams of the organization, sorted by `name` (or `created_at`). Pass `archived=true` to list archived teams instead.',
            '',
            'Filter by `kind` or `branch_id`; `search` matches the team name. Each team includes its branch and `_count.members`, the number of current members.',
            '',
            'Results are limited to your scope: with organization-wide `organizations.teams.read` you see every team, otherwise only teams in your branches and teams you belong to.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TeamQuerySchema)) query: TeamQuery) {
        return this.teams.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('organizations.teams.read')
    @ApiParam({ name: 'id', description: 'ID of the team (UUID).' })
    @ApiOperation({
        summary: 'Get a team',
        description: 'Returns a team with its branch, parent team and current members (each with `team_role`, job title and user profile), oldest member first. Archived teams can also be fetched. You only see teams inside your scope: with `organizations.teams.read` at organization level you see every team, otherwise only teams in your branches and teams you belong to; other teams answer `404` `team_not_found`.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.teams.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('organizations.teams.manage')
    @ApiOperation({
        summary: 'Create a team',
        description: [
            'Creates a team: a group of members used for scoping roles and records, assigning work and reporting. A team can belong to one branch and sit under a parent team.',
            '',
            '`task_key` is the prefix used for the team\'s task numbers (for example `WEB` gives `WEB-123`) and must be unique in the organization. Records a `team.created` audit event and emits `organizations.team.created`.',
            '',
            '**Errors.** `404` `reference_not_found` when `branch_id` or `parent_team_id` is not in the organization; `409` `team_conflict` when the task key is taken.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTeamDto) {
        return this.teams.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('organizations.teams.manage')
    @ApiParam({ name: 'id', description: 'ID of the team (UUID).' })
    @ApiOperation({
        summary: 'Update a team',
        description: [
            'Updates a team. Send only the fields you want to change. Records a `team.updated` audit event and emits `organizations.team.updated` with the changes.',
            '',
            '**Errors.** `404` `team_not_found` (also outside your scope) or `reference_not_found`; `409` `team_cycle` when the team is set as its own parent; `409` `team_conflict` when the task key is taken.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTeamDto) {
        return this.teams.update(ctx, id, dto);
    }

    @Post(':id/archive')
    @RequirePermission('organizations.teams.manage')
    @ApiParam({ name: 'id', description: 'ID of the team (UUID).' })
    @ApiOperation({
        summary: 'Archive a team',
        description: 'Archives a team: it leaves the default team list but keeps its members and history, and can be restored at any time. Records a `team.archived` audit event and emits `organizations.team.archived`. Returns the team.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.teams.archive(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('organizations.teams.manage')
    @ApiParam({ name: 'id', description: 'ID of the team (UUID).' })
    @ApiOperation({
        summary: 'Restore a team',
        description: 'Brings an archived team back to the active list. Records a `team.restored` audit event and emits `organizations.team.restored`. Returns the team; `404` `team_not_found` when it does not exist in the organization.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.teams.restore(ctx, id);
    }

    @Post(':id/members')
    @RequirePermission('organizations.teams.members.manage')
    @ApiParam({ name: 'id', description: 'ID of the team (UUID).' })
    @ApiOperation({
        summary: 'Add a team member',
        description: 'Adds a member to the team, optionally with a free-text `team_role`. Adding someone who is already in the team updates their `team_role`; adding someone who left rejoins them. Team-scoped permissions update immediately. Records a `membership.team_assigned` audit event. `404` `membership_not_found` when the member is not in the organization.',
    })
    addMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddTeamMemberDto) {
        return this.teams.addMember(ctx, id, dto);
    }

    @Delete(':id/members/:membershipId')
    @RequirePermission('organizations.teams.members.manage')
    @ApiParam({ name: 'id', description: 'ID of the team (UUID).' })
    @ApiParam({ name: 'membershipId', description: 'ID of the member (membership, UUID) to remove from the team.' })
    @ApiOperation({
        summary: 'Remove a team member',
        description: 'Ends a member\'s place in the team; the past membership stays in the history. Team-scoped permissions update immediately. Records a `membership.team_removed` audit event. `404` `team_member_not_found` when the member is not currently in the team.',
    })
    removeMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('membershipId', ParseUUIDPipe) membershipId: string) {
        return this.teams.removeMember(ctx, id, membershipId);
    }
}
