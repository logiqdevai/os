import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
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
    @ApiOperation({ summary: 'Design reviews of a board with per-frame decisions (VIEWER)' })
    reviews(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(ReviewListQuerySchema)) q: ReviewListQuery) {
        return this.collab.listReviews(ctx, id, q);
    }

    @Post(':id/reviews')
    @RequirePermission(REVIEWS_PERM)
    @ApiOperation({ summary: 'Request a design review of frames from members (COMMENTER + boards.reviews.manage)' })
    createReview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateReviewSchema)) dto: CreateReviewDto) {
        return this.collab.createReview(ctx, id, dto);
    }

    @Post(':id/reviews/:reviewId/decisions')
    @HttpCode(200)
    @RequirePermission(REVIEWS_PERM)
    @ApiOperation({ summary: 'Approve or request changes on one frame or all frames of a review (requested reviewer); tied to the current version' })
    decide(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('reviewId', ParseUUIDPipe) reviewId: string, @Body(v(ReviewDecisionSchema)) dto: ReviewDecisionDto) {
        return this.collab.decide(ctx, id, reviewId, dto);
    }

    @Post(':id/reviews/:reviewId/cancel')
    @HttpCode(200)
    @RequirePermission(REVIEWS_PERM)
    @ApiOperation({ summary: 'Cancel a review (requester or board owner)' })
    cancelReview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('reviewId', ParseUUIDPipe) reviewId: string) {
        return this.collab.cancelReview(ctx, id, reviewId);
    }

    // Frame dev status
    @Get(':id/frames')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: 'Frame dev statuses (ready frames that changed since become CHANGED_AFTER_READY) (VIEWER)' })
    frames(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.listFrames(ctx, id);
    }

    @Patch(':id/frames/:nodeId/status')
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({ summary: 'Set a frame dev status and optionally link a Task (EDITOR)' })
    setFrame(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('nodeId', NodeIdPipe) nodeId: string, @Body(v(SetFrameStatusSchema)) dto: SetFrameStatusDto) {
        return this.collab.setFrameStatus(ctx, id, nodeId, dto);
    }

    // Libraries
    @Get('libraries')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: 'Published libraries of the organization' })
    libraries(@CurrentOrg() ctx: OrgContext) {
        return this.collab.listLibraries(ctx);
    }

    @Post('libraries/:libraryId/archive')
    @HttpCode(200)
    @RequirePermission(LIBRARIES_PERM)
    @ApiOperation({ summary: 'Archive a library (no new subscribers or inserts) (boards.libraries.manage + EDITOR on its board)' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('libraryId', ParseUUIDPipe) libraryId: string) {
        return this.collab.archiveLibrary(ctx, libraryId, true);
    }

    @Post('libraries/:libraryId/restore')
    @HttpCode(200)
    @RequirePermission(LIBRARIES_PERM)
    @ApiOperation({ summary: 'Restore an archived library' })
    restoreLibrary(@CurrentOrg() ctx: OrgContext, @Param('libraryId', ParseUUIDPipe) libraryId: string) {
        return this.collab.archiveLibrary(ctx, libraryId, false);
    }

    @Get(':id/libraries')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: 'Libraries with this board\'s subscriptions and pending updates (VIEWER)' })
    boardLibraries(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.listLibraries(ctx, id);
    }

    @Get(':id/libraries/publishable')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: 'Components, styles and variable collections this board can publish, and its library (VIEWER)' })
    publishable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.publishable(ctx, id);
    }

    @Post(':id/libraries/publish')
    @RequirePermission(LIBRARIES_PERM)
    @ApiOperation({ summary: 'Publish this board\'s components, styles and variables as a library version (EDITOR + boards.libraries.manage)' })
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(PublishLibrarySchema)) dto: PublishLibraryDto) {
        return this.collab.publish(ctx, id, dto);
    }

    @Put(':id/libraries/:libraryId')
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({ summary: 'Use a library on this board (EDITOR)' })
    subscribe(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('libraryId', ParseUUIDPipe) libraryId: string) {
        return this.collab.subscribe(ctx, id, libraryId, true);
    }

    @Delete(':id/libraries/:libraryId')
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({ summary: 'Stop using a library on this board (inserted instances stay) (EDITOR)' })
    unsubscribe(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('libraryId', ParseUUIDPipe) libraryId: string) {
        return this.collab.subscribe(ctx, id, libraryId, false);
    }

    @Post(':id/libraries/:libraryId/insert')
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({ summary: 'Insert library components (as instances), styles or variables (EDITOR)' })
    insert(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('libraryId', ParseUUIDPipe) libraryId: string, @Body(v(LibraryInsertSchema)) dto: LibraryInsertDto) {
        return this.collab.insert(ctx, id, libraryId, dto);
    }

    @Get(':id/library-updates')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: '"Updates available": per-asset changes since the accepted version of each library (VIEWER)' })
    updates(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.updates(ctx, id);
    }

    @Post(':id/libraries/:libraryId/accept-update')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.update)
    @ApiOperation({ summary: 'Accept the latest library version (all or some assets); instances keep overrides (EDITOR)' })
    accept(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('libraryId', ParseUUIDPipe) libraryId: string, @Body(v(LibraryUpdateSchema)) dto: LibraryUpdateDto) {
        return this.collab.acceptUpdate(ctx, id, libraryId, dto);
    }

    // Voting
    @Get(':id/votes')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: 'Voting sessions (results once closed) and my votes (VIEWER)' })
    votes(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.listVotes(ctx, id);
    }

    @Post(':id/votes')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: 'Start a time-boxed vote (facilitator: EDITOR)' })
    startVote(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(StartVoteSchema)) dto: StartVoteDto) {
        return this.collab.startVote(ctx, id, dto);
    }

    @Post(':id/votes/:sessionId/cast')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.comment)
    @ApiOperation({ summary: 'Add (+1) or take back (-1) a vote on a sticky or layer (COMMENTER + boards.comments.create)' })
    cast(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('sessionId', ParseUUIDPipe) sessionId: string, @Body(v(CastVoteSchema)) dto: CastVoteDto) {
        return this.collab.cast(ctx, id, sessionId, dto);
    }

    @Post(':id/votes/:sessionId/close')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: 'End a vote and reveal results (facilitator: EDITOR)' })
    closeVote(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('sessionId', ParseUUIDPipe) sessionId: string) {
        return this.collab.closeVote(ctx, id, sessionId);
    }

    // Facilitation
    @Get(':id/facilitation')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: 'Timer, spotlight, private mode, lock and hidden cursors (VIEWER)' })
    facilitation(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.collab.getFacilitation(ctx, id);
    }

    @Patch(':id/facilitation')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({ summary: 'Change facilitation: timer start/pause/resume/add/stop, spotlight, private mode, lock, hide cursors (facilitator: EDITOR)' })
    setFacilitation(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(FacilitationSchema)) dto: FacilitationDto) {
        return this.collab.setFacilitation(ctx, id, dto);
    }
}
