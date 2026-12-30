import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { DocsPollsService } from '../services/polls.service';
import { CreatePollDto, PollQuery, PollQuerySchema, UpdatePollDto, VotePollDto } from '../dto/poll.dto';

/**
 * 15 §5b — polls. Managing a poll (edit, close, reopen, archive, delete) is allowed to its owner or to holders of
 * docs.polls.update / docs.polls.delete; the service checks that, the guard only the base key.
 */
@ApiTags('Docs · Polls')
@ApiBearerAuth()
@Controller('docs/polls')
@UseGuards(JwtGuard, PermissionsGuard)
export class DocsPollsController {
    constructor(private readonly polls: DocsPollsService) { }

    @Get()
    @RequirePermission('docs.polls.read')
    @ApiOperation({ summary: 'List polls (status OPEN / CLOSED, mine, space, search)' })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PollQuerySchema)) query: PollQuery) {
        return this.polls.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('docs.polls.read')
    @ApiOperation({ summary: 'Get a poll with options, my vote and the results I may see' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('docs.polls.create')
    @ApiOperation({ summary: 'Create a poll (also used by the chat composer before sharing it)' })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreatePollDto) {
        return this.polls.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('docs.polls.read')
    @ApiOperation({ summary: 'Edit a poll (owner or docs.polls.update)' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePollDto) {
        return this.polls.update(ctx, id, dto);
    }

    @Put(':id/vote')
    @RequirePermission('docs.polls.vote')
    @ApiOperation({ summary: 'Vote, change my vote, or take it back with an empty list' })
    vote(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: VotePollDto) {
        return this.polls.vote(ctx, id, dto.option_ids);
    }

    @Post(':id/close')
    @RequirePermission('docs.polls.read')
    @ApiOperation({ summary: 'Close a poll (owner or docs.polls.update)' })
    close(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.setClosed(ctx, id, true);
    }

    @Post(':id/reopen')
    @RequirePermission('docs.polls.read')
    @ApiOperation({ summary: 'Reopen a closed poll (owner or docs.polls.update)' })
    reopen(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.setClosed(ctx, id, false);
    }

    @Post(':id/archive')
    @RequirePermission('docs.polls.read')
    @ApiOperation({ summary: 'Archive a poll (owner or docs.polls.update); it closes and leaves the list' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.setArchived(ctx, id, true);
    }

    @Post(':id/unarchive')
    @RequirePermission('docs.polls.read')
    @ApiOperation({ summary: 'Unarchive a poll (owner or docs.polls.update)' })
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.setArchived(ctx, id, false);
    }

    @Delete(':id')
    @RequirePermission('docs.polls.read')
    @ApiOperation({ summary: 'Delete a poll and its votes (owner or docs.polls.delete)' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.remove(ctx, id);
    }

    @Post(':id/export')
    @RequirePermission('docs.polls.export')
    @ApiOperation({ summary: 'Export results as CSV (named polls include voters; anonymous polls only counts)' })
    export(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.exportCsv(ctx, id);
    }
}
