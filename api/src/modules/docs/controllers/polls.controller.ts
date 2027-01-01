import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { DocsPollsService } from '../services/polls.service';
import { CreatePollDto, PollQuery, PollQuerySchema, UpdatePollDto, VotePollDto } from '../dto/poll.dto';

/**
 * 15 §5b — polls. Managing a poll (edit, close, reopen, archive, delete) is allowed to its owner or to holders of
 * docs.polls.update / docs.polls.delete; the service checks that, the guard only the base key.
 */
const POLL_ID = { name: 'id', description: 'ID of the poll (UUID).' };

@ApiTags('Docs · Polls')
@ApiBearerAuth()
@Controller('docs/polls')
@UseGuards(JwtGuard, PermissionsGuard)
export class DocsPollsController {
    constructor(private readonly polls: DocsPollsService) { }

    @Get()
    @RequirePermission('docs.polls.read')
    @ApiOperation({
        summary: 'List polls',
        description: [
            "Returns a paginated list of the organization's polls, newest first by default (`order_by` accepts `created_at`, `updated_at` or `closes_at`). Archived polls are excluded unless `archived=true`.",
            '',
            'Filter with `status` (`OPEN` or `CLOSED`; a poll whose `closes_at` has passed counts as closed), `space_id`, `mine=true` for polls you created, and `search` on the question.',
            '',
            'Each poll has its options, your own vote in `my_option_ids`, and `can_vote`, `can_manage`, `can_delete` and `can_export` flags. Vote counts and `total_voters` are `null` when you may not see results yet (`results_visible: false`). Voter names are only returned by the get endpoint.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PollQuerySchema)) query: PollQuery) {
        return this.polls.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('docs.polls.read')
    @ApiOperation({
        summary: 'Get a poll',
        description: [
            'Returns one poll with its options, your vote and the results you may see.',
            '',
            'Results are visible to the owner and `docs.polls.update` holders, to everyone once the poll is closed, and otherwise according to `results_visibility`: `ALWAYS`, `AFTER_VOTE` (once you voted) or `AFTER_CLOSE`. When visible, each option has `vote_count` and, for named polls, up to 30 `voters`. Anonymous polls never return voter names. Answers `404` `wiki_poll_not_found` when the poll does not exist.',
        ].join('\n'),
    })
    @ApiParam(POLL_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('docs.polls.create')
    @ApiOperation({
        summary: 'Create a poll',
        description: [
            'Creates an open poll owned by you, with 2 to 20 options in display order. Polls can be shared into chat messages, where members vote inline; pass `created_in_channel_id` to record the channel it was created from.',
            '',
            'Defaults: single choice, named votes, results visible `ALWAYS`, vote changes allowed, no closing time. `max_choices` only applies with `allow_multiple`.',
            '',
            '**Errors.** `400` `poll_options_too_few`, `poll_option_empty`, `poll_option_duplicate` (labels compared case-insensitively), `poll_max_choices_invalid` (limit above the number of options), `poll_closes_at_past` or `wiki_space_not_found`. Records `wiki_poll.created`, emits `docs.poll.created` and returns the poll as the get endpoint does.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreatePollDto) {
        return this.polls.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('docs.polls.read')
    @ApiOperation({
        summary: 'Update a poll',
        description: [
            'Changes the question, description, settings or options of a poll. Only the poll owner (while they hold `docs.polls.create`) or a holder of `docs.polls.update` can do this; others get `403` `permission_denied`.',
            '',
            '`options` replaces the whole list in the order given: include the `id` of each option to keep or rename, and omit `id` for new ones. Options that already have votes cannot be removed (`409` `poll_option_has_votes`), and `400` `poll_option_mismatch` means an `id` belongs to another poll. After the first vote, `is_anonymous` (`409` `poll_anonymous_locked`) and `allow_multiple` (`409` `poll_choice_mode_locked`) can no longer change.',
            '',
            'Connected clients are notified in real time. Records `wiki_poll.updated` and returns the poll.',
        ].join('\n'),
    })
    @ApiParam(POLL_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePollDto) {
        return this.polls.update(ctx, id, dto);
    }

    @Put(':id/vote')
    @RequirePermission('docs.polls.vote')
    @ApiOperation({
        summary: 'Vote on a poll',
        description: [
            'Sets your vote to the options in `option_ids`, replacing any earlier vote. Send an empty list to take your vote back. Only members can vote (`403` `poll_vote_member_only`).',
            '',
            '**Errors.** `400` `poll_closed` when the poll is closed or archived; `400` `poll_option_invalid` for an option of another poll; `400` `poll_single_choice` when picking several options on a single-choice poll; `400` `poll_too_many_choices` above `max_choices`; `409` `poll_vote_locked` when you already voted and vote changes are off.',
            '',
            'Audit events record which options were picked, except on anonymous polls, where they only record that a vote happened. Connected clients are notified in real time. Returns the poll.',
        ].join('\n'),
    })
    @ApiParam(POLL_ID)
    vote(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: VotePollDto) {
        return this.polls.vote(ctx, id, dto.option_ids);
    }

    @Post(':id/close')
    @RequirePermission('docs.polls.read')
    @ApiOperation({
        summary: 'Close a poll',
        description: 'Closes a poll so it stops accepting votes; results become visible to everyone. Closing an already closed poll changes nothing. Only the owner of the poll (who also holds `docs.polls.create`) or someone with `docs.polls.update` can do this; anyone else gets `403` `permission_denied`. Records `wiki_poll.closed`, emits `docs.poll.closed` and returns the poll.',
    })
    @ApiParam(POLL_ID)
    close(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.setClosed(ctx, id, true);
    }

    @Post(':id/reopen')
    @RequirePermission('docs.polls.read')
    @ApiOperation({
        summary: 'Reopen a poll',
        description: 'Reopens a closed poll so members can vote again. If it closed because its `closes_at` passed, that closing time is cleared. Only the owner of the poll (who also holds `docs.polls.create`) or someone with `docs.polls.update` can do this; anyone else gets `403` `permission_denied`. Records `wiki_poll.reopened`, emits `docs.poll.reopened` and returns the poll.',
    })
    @ApiParam(POLL_ID)
    reopen(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.setClosed(ctx, id, false);
    }

    @Post(':id/archive')
    @RequirePermission('docs.polls.read')
    @ApiOperation({
        summary: 'Archive a poll',
        description: 'Archives a poll: it is closed if still open and leaves the default poll list, but is never purged and can be unarchived. Only the owner of the poll (who also holds `docs.polls.create`) or someone with `docs.polls.update` can do this; anyone else gets `403` `permission_denied`. Records `wiki_poll.archived` and returns the poll.',
    })
    @ApiParam(POLL_ID)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.setArchived(ctx, id, true);
    }

    @Post(':id/unarchive')
    @RequirePermission('docs.polls.read')
    @ApiOperation({
        summary: 'Unarchive a poll',
        description: 'Returns an archived poll to the poll list. It stays closed; reopen it to accept votes again. Only the owner of the poll (who also holds `docs.polls.create`) or someone with `docs.polls.update` can do this; anyone else gets `403` `permission_denied`. Records `wiki_poll.unarchived` and returns the poll.',
    })
    @ApiParam(POLL_ID)
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.setArchived(ctx, id, false);
    }

    @Delete(':id')
    @RequirePermission('docs.polls.read')
    @ApiOperation({
        summary: 'Delete a poll',
        description: 'Moves a poll, with its votes, to the Docs trash. It can be restored from the trash until the trash period ends, after which it is deleted permanently. Only the owner (while they hold `docs.polls.create`) or a holder of `docs.polls.delete` can delete a poll (`403` `permission_denied`). Returns `id`, `trashed: true` and `purge_at`.',
    })
    @ApiParam(POLL_ID)
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.remove(ctx, id);
    }

    @Post(':id/export')
    @RequirePermission('docs.polls.export')
    @ApiOperation({
        summary: 'Export poll results',
        description: [
            'Returns the results as CSV text in a JSON object: `{ filename, content }`.',
            '',
            'Each option has a row with its vote count. For named polls, each vote adds a row with the voter email and `voted_at`; anonymous polls export counts only. The export ignores `results_visibility`. Records the `wiki_poll.exported` audit event.',
        ].join('\n'),
    })
    @ApiParam(POLL_ID)
    export(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.polls.exportCsv(ctx, id);
    }
}
