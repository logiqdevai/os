import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { BOARD_PERMS } from './services/boards-access.service';
import { BoardCollabService, LIBRARIES_PERM, REVIEWS_PERM } from './services/board-collab.service';
import {
    CastVoteDto, CastVoteSchema, CreateReviewDto, CreateReviewSchema, FacilitationDto, FacilitationSchema, LibraryInsertDto, LibraryInsertSchema, LibraryUpdateDto, LibraryUpdateSchema,
    PublishLibraryDto, PublishLibrarySchema, ReviewDecisionDto, ReviewDecisionSchema, ReviewListQuery, ReviewListQuerySchema, SetFrameStatusDto, SetFrameStatusSchema, StartVoteDto, StartVoteSchema,
} from './dto/board-collab.dto';

const v = <T extends z.ZodTypeAny>(s: T) => new ZodValidationPipe(s);
const NodeIdPipe = new ZodValidationPipe(z.string().min(1).max(64));

const BOARD_ID = 'ID of the board (UUID).';
const LIBRARY_ID = 'ID of the library (UUID).';

/**
 * 21 §5 / §7 / §11 — reviews, frame dev status, libraries, voting and facilitation. Every route needs `boards.boards.read`
 * (or the feature's key); the board role is checked in the service (see each summary).
 */
@ApiTags('Boards')
@ApiBearerAuth()
@Controller('boards')
@UseGuards(JwtGuard, PermissionsGuard)
export class BoardCollabController {
    constructor(private readonly collab: BoardCollabService) { }

    // Design review
    @Get(':id/reviews')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'List design reviews',
        description: 'Returns up to 100 design reviews of the board, newest first, with the requester, reviewers, frames under review (`node_ids`), `status`, `due_at` and every per-frame decision with the version it was made on. `i_am_reviewer` tells whether you were asked to review. Filter by `status`: `OPEN`, `APPROVED`, `CHANGES_REQUESTED`, `CANCELLED` or `all` (default).',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    reviews(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(ReviewListQuerySchema)) q: ReviewListQuery) {
        return this.collab.listReviews(ctx, id, q);
    }

    @Post(':id/reviews')
    @RequirePermission(REVIEWS_PERM)
    @ApiOperation({
        summary: 'Request a design review',
        description: [
            'Asks members to review up to 50 frames (`node_ids`) of the board, with an optional `message` and `due_at`, and returns `{ id, version_id }`. The review is tied to the latest saved version of the board. Frames that have no dev status yet are marked `IN_REVIEW`. Reviewers are notified.',
            '',
            'Needs the Commenter role on the board (`403` `board_role_required`). Reviewers who are not members of the organization are ignored; `400` `board_review_no_reviewers` when none remain. Records a `board.review_requested` audit event and emits `boards.review.requested`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    createReview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateReviewSchema)) dto: CreateReviewDto) {
        return this.collab.createReview(ctx, id, dto);
    }

    @Post(':id/reviews/:reviewId/decisions')
    @HttpCode(200)
    @RequirePermission(REVIEWS_PERM)
    @ApiOperation({
        summary: 'Decide on a design review',
        description: [
            'Records your decision, `APPROVED` or `CHANGES_REQUESTED` with an optional `note`, on one frame (`node_id`) or on every frame of the review, tied to the latest saved version. Deciding again replaces your earlier decision. The requester is notified.',
            '',
            'The review becomes `CHANGES_REQUESTED` as soon as any decision requests changes, and `APPROVED` once every reviewer approved every frame. Returns `{ status, version_id }`.',
            '',
            'Errors: `403` `board_review_not_reviewer` (only the requested reviewers can decide), `409` `board_review_closed` (the review was cancelled), `400` `board_review_frame_unknown`, `404` `board_review_not_found`. Emits `boards.frame.approved` or `boards.frame.changes_requested`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'reviewId', description: 'ID of the design review (UUID).' })
    decide(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('reviewId', ParseUUIDPipe) reviewId: string, @Body(v(ReviewDecisionSchema)) dto: ReviewDecisionDto) {
        return this.collab.decide(ctx, id, reviewId, dto);
    }

    @Post(':id/reviews/:reviewId/cancel')
    @HttpCode(200)
    @RequirePermission(REVIEWS_PERM)
    @ApiOperation({
        summary: 'Cancel a design review',
        description: 'Cancels a review; reviewers can no longer decide on it. Only the person who requested it, the board owner or a holder of `boards.boards.manage_all` can cancel (`403` `board_role_required`). Records a `board.review_cancelled` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'reviewId', description: 'ID of the design review (UUID).' })
    cancelReview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('reviewId', ParseUUIDPipe) reviewId: string) {
        return this.collab.cancelReview(ctx, id, reviewId);
    }

    // Frame dev status
    @Get(':id/frames')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'List frame dev statuses',
        description: 'Returns the dev status of each tracked frame (`DRAFT`, `IN_REVIEW`, `READY_FOR_DEV`, `CHANGED_AFTER_READY` or `DONE`), most recently changed first, with who set it and the linked task. Frames marked ready whose content has changed since are moved to `CHANGED_AFTER_READY` when you read the list, which emits `boards.frame.status_changed`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    frames(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.listFrames(ctx, id);
    }

    @Patch(':id/frames/:nodeId/status')
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({
        summary: 'Set a frame dev status',
        description: [
            'Sets the dev status of a frame (`DRAFT`, `IN_REVIEW`, `READY_FOR_DEV` or `DONE`), with an optional `name` and `page_key`, and links a task with `task_id` (`null` unlinks it). Marking a frame `READY_FOR_DEV` fingerprints its content, so later changes show up as `CHANGED_AFTER_READY`, and notifies the board owner.',
            '',
            'Needs the Editor role. Errors: `404` `task_not_found`, `404` `board_node_not_found` (the frame does not exist when marking it ready). Records a `board.frame_status_changed` audit event and emits `boards.frame.status_changed`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'nodeId', description: 'ID of the frame node in the scene graph, e.g. `12:345`.' })
    setFrame(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('nodeId', NodeIdPipe) nodeId: string, @Body(v(SetFrameStatusSchema)) dto: SetFrameStatusDto) {
        return this.collab.setFrameStatus(ctx, id, nodeId, dto);
    }

    // Libraries
    @Get('libraries')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'List organization libraries',
        description: 'Returns the published, non-archived libraries of the organization, sorted by name: the source board, `latest_version`, `published_at`, the release `notes` and the assets of the latest version (`key`, `type`, `name`, `description`). Libraries whose board is in the trash are left out. Full members see every published library; guests, external collaborators and service accounts see only the libraries of boards they can open.',
    })
    libraries(@CurrentOrg() ctx: OrgContext) {
        return this.collab.listLibraries(ctx);
    }

    @Post('libraries/:libraryId/archive')
    @HttpCode(200)
    @RequirePermission(LIBRARIES_PERM)
    @ApiOperation({
        summary: 'Archive a library',
        description: "Archives a library: it drops out of library lists, and boards can no longer add it, insert from it or take its updates. Boards keep the instances they already inserted. Needs the Editor role on the library's board. Records a `board.library_archived` audit event.",
    })
    @ApiParam({ name: 'libraryId', description: LIBRARY_ID })
    archive(@CurrentOrg() ctx: OrgContext, @Param('libraryId', ParseUUIDPipe) libraryId: string) {
        return this.collab.archiveLibrary(ctx, libraryId, true);
    }

    @Post('libraries/:libraryId/restore')
    @HttpCode(200)
    @RequirePermission(LIBRARIES_PERM)
    @ApiOperation({
        summary: 'Restore an archived library',
        description: "Brings an archived library back, so boards can add it and insert from it again. Needs the Editor role on the library's board. `404` `board_library_not_found` for an unknown library. Records a `board.library_restored` audit event.",
    })
    @ApiParam({ name: 'libraryId', description: LIBRARY_ID })
    restoreLibrary(@CurrentOrg() ctx: OrgContext, @Param('libraryId', ParseUUIDPipe) libraryId: string) {
        return this.collab.archiveLibrary(ctx, libraryId, false);
    }

    @Get(':id/libraries')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'List libraries for a board',
        description: "Returns the organization's libraries like the library list, and for this board whether it uses each one (`subscribed`), the version it accepted (`accepted_version`) and whether a newer version is available (`update_available`).",
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    boardLibraries(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.listLibraries(ctx, id);
    }

    @Get(':id/libraries/publishable')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'List publishable library assets',
        description: 'Returns what this board could publish as a library (its components, styles and variable collections) and its existing `library`, if any, with `latest_version` and whether it is archived.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    publishable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.publishable(ctx, id);
    }

    @Post(':id/libraries/publish')
    @RequirePermission(LIBRARIES_PERM)
    @ApiOperation({
        summary: 'Publish a board as a library',
        description: [
            "Publishes the board's components, styles and variables as a new library version, and creates the library on the first publish (named `name`, default the board title). Publishing also unarchives an archived library. Owners of boards that use the library are notified that an update is available.",
            '',
            'Needs the Editor role on the board; `400` `board_library_empty` when there is nothing to publish. Returns `{ library_id, version, assets }`. Records a `board.library_published` audit event and emits `boards.library.published`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(PublishLibrarySchema)) dto: PublishLibraryDto) {
        return this.collab.publish(ctx, id, dto);
    }

    @Put(':id/libraries/:libraryId')
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({
        summary: 'Use a library on a board',
        description: 'Adds a library to this board, pinned at its latest version. Idempotent. Needs the Editor role. A board cannot use its own library (`400` `board_library_self`); archived, unpublished or unknown libraries answer `404` `board_library_not_found`. Records a `board.library_subscribed` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'libraryId', description: LIBRARY_ID })
    subscribe(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('libraryId', ParseUUIDPipe) libraryId: string) {
        return this.collab.subscribe(ctx, id, libraryId, true);
    }

    @Delete(':id/libraries/:libraryId')
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({
        summary: 'Stop using a library on a board',
        description: 'Removes a library from this board. Instances already inserted stay on the board. Needs the Editor role. Records a `board.library_unsubscribed` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'libraryId', description: LIBRARY_ID })
    unsubscribe(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('libraryId', ParseUUIDPipe) libraryId: string) {
        return this.collab.subscribe(ctx, id, libraryId, false);
    }

    @Post(':id/libraries/:libraryId/insert')
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({
        summary: 'Insert library assets',
        description: 'Inserts up to 50 library assets (`asset_keys`) from the version this board accepted: components become instances, styles and variables are added to the board. Place them with `page_key`, `x` and `y`. Needs the Editor role, and the board must use the library (`400` `board_library_not_subscribed`). Records a `board.library_inserted` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'libraryId', description: LIBRARY_ID })
    insert(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('libraryId', ParseUUIDPipe) libraryId: string, @Body(v(LibraryInsertSchema)) dto: LibraryInsertDto) {
        return this.collab.insert(ctx, id, libraryId, dto);
    }

    @Get(':id/library-updates')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'List library updates for a board',
        description: 'For each library this board uses that has a newer version, returns `from_version`, `to_version`, the release `notes`, `published_at` and the per-asset `changes` between the accepted and the latest version. Up-to-date and archived libraries are left out.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    updates(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.updates(ctx, id);
    }

    @Post(':id/libraries/:libraryId/accept-update')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({
        summary: 'Accept a library update',
        description: 'Updates this board to the latest version of a library. Pass `asset_keys` to update only some assets; the accepted version moves forward once no asset is left behind. Instances update in place and keep their overrides. Needs the Editor role; `400` `board_library_not_subscribed` when the board does not use the library. Returns the update result with `accepted_version`. Records a `board.library_update_accepted` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'libraryId', description: LIBRARY_ID })
    accept(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('libraryId', ParseUUIDPipe) libraryId: string, @Body(v(LibraryUpdateSchema)) dto: LibraryUpdateDto) {
        return this.collab.acceptUpdate(ctx, id, libraryId, dto);
    }

    // Voting
    @Get(':id/votes')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'List voting sessions',
        description: 'Returns the 20 most recent voting sessions of the board, newest first, with their settings, `status`, `ends_at`, the number of voters, your votes (`my_votes`) and how many you have left (`my_remaining`). Per-node `results` are only returned once a vote is closed, and anonymous votes never name voters. Votes past their end time are closed first.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    votes(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.listVotes(ctx, id);
    }

    @Post(':id/votes')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'Start a vote',
        description: 'Starts a vote on the board and returns its `id`. People with the Commenter role or higher can then place up to `votes_per_person` votes (default 3) on sticky notes or layers. Set `anonymous` to hide who voted for what, and `duration_s` to end the vote automatically. Only one vote can run on a board at a time (`409` `board_vote_open`). Needs the Editor role (`403` `board_role_required`). Records a `board.vote_started` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    startVote(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(StartVoteSchema)) dto: StartVoteDto) {
        return this.collab.startVote(ctx, id, dto);
    }

    @Post(':id/votes/:sessionId/cast')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.comment)
    @ApiOperation({
        summary: 'Cast or withdraw a vote',
        description: 'Adds one of your votes to a node (`delta: 1`, the default) or takes one back (`delta: -1`). You can place several votes on the same node. Needs the Commenter role. Errors: `409` `board_vote_closed`, `409` `board_vote_none_left` when you have used all your votes, `403` `board_vote_members_only` for callers that are not members, `404` `board_vote_not_found`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'sessionId', description: 'ID of the voting session (UUID).' })
    cast(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('sessionId', ParseUUIDPipe) sessionId: string, @Body(v(CastVoteSchema)) dto: CastVoteDto) {
        return this.collab.cast(ctx, id, sessionId, dto);
    }

    @Post(':id/votes/:sessionId/close')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'End a vote',
        description: 'Ends a vote and reveals its results to everyone on the board. Needs the Editor role (`403` `board_role_required`). Records a `board.vote_closed` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'sessionId', description: 'ID of the voting session (UUID).' })
    closeVote(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('sessionId', ParseUUIDPipe) sessionId: string) {
        return this.collab.closeVote(ctx, id, sessionId);
    }

    // Facilitation
    @Get(':id/facilitation')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'Get the facilitation state',
        description: 'Returns the facilitation state of the board: `timer` (`ends_at` while running, `paused_left_s` while paused), `spotlight`, `private_mode`, `locked` and `locked_by`, `hide_cursors`, plus `can_facilitate` (whether you hold the Editor role or higher) and `server_time` to correct for clock drift.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    facilitation(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.getFacilitation(ctx, id);
    }

    @Patch(':id/facilitation')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'Update the facilitation state',
        description: [
            'Changes facilitation for everyone on the board and returns the new state. Send only what changes:',
            '',
            '- `timer`: `start` with `duration_s`, `pause`, `resume`, `add` with `seconds` (may be negative) or `stop`.',
            '- `spotlight`: an object (optionally with your `peer_id`) makes everyone follow you; `null` ends it.',
            "- `private_mode`: hides other people's sticky notes until it is turned off.",
            '- `locked`: only the owner and the facilitator who locked the board can edit until it is unlocked.',
            '- `hide_cursors`: hides the cursors of other people.',
            '',
            'Needs the Editor role (`403` `board_role_required`). Records a `board.facilitation_changed` audit event; open sessions update live.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    setFacilitation(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(FacilitationSchema)) dto: FacilitationDto) {
        return this.collab.setFacilitation(ctx, id, dto);
    }
}
