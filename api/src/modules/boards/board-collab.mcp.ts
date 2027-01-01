import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { BOARD_PERMS as P } from './services/boards-access.service';
import { BoardCollabService, LIBRARIES_PERM, REVIEWS_PERM } from './services/board-collab.service';
import {
    CastVoteSchema, CreateReviewSchema, FacilitationSchema, LibraryInsertSchema, LibraryUpdateSchema, PublishLibrarySchema, ReviewDecisionSchema, ReviewListQuerySchema, SetFrameStatusSchema, StartVoteSchema,
} from './dto/board-collab.dto';
import { boardIdInput } from './dto/board-id.schema';

/**
 * 21 §21 — MCP tools for reviews, frame dev status, libraries, voting and facilitation: the same service, permission
 * keys and board roles as REST.
 */
@Injectable()
export class BoardCollabMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly collab: BoardCollabService) { }

    onModuleInit() {
        const M = ModuleKey.BOARDS;
        const R = 'board';
        this.registry.registerMany([
            {
                name: 'boards_reviews_list', description: 'List design reviews of a board with reviewers, per-frame decisions (approved / changes requested, with the version each was made on) and status.',
                permission: P.read, module: M, resource_type: R, input: boardIdInput.merge(ReviewListQuerySchema), read_only: true,
                handler: (ctx, { board_id, ...q }) => this.collab.listReviews(ctx, board_id, q),
            },
            {
                name: 'boards_review_cancel', description: 'Cancel an open design review. Only the person who requested it or the board owner can cancel.',
                permission: REVIEWS_PERM, module: M, resource_type: R, input: boardIdInput.merge(z.object({ review_id: z.string().uuid() })), read_only: false,
                handler: (ctx, { board_id, review_id }) => this.collab.cancelReview(ctx, board_id, review_id),
            },
            {
                name: 'boards_review_request', description: 'Request a design review of frames (node_ids) from members (reviewer_membership_ids). Frames move to "In review". Needs boards.reviews.manage and the Commenter role.',
                permission: REVIEWS_PERM, module: M, resource_type: R, input: boardIdInput.merge(CreateReviewSchema), read_only: false,
                handler: (ctx, { board_id, ...dto }) => this.collab.createReview(ctx, board_id, dto),
            },
            {
                name: 'boards_review_decide', description: 'As a requested reviewer, approve or request changes on one frame (node_id) or all frames of a review. The decision records the current version id.',
                permission: REVIEWS_PERM, module: M, resource_type: R, input: boardIdInput.merge(z.object({ review_id: z.string().uuid() })).merge(ReviewDecisionSchema), read_only: false,
                handler: (ctx, { board_id, review_id, ...dto }) => this.collab.decide(ctx, board_id, review_id, dto),
            },
            {
                name: 'boards_frames_status_list', description: 'Frame dev statuses of a board (DRAFT, IN_REVIEW, READY_FOR_DEV, CHANGED_AFTER_READY, DONE) with linked Tasks. Ready frames that changed since are reported as CHANGED_AFTER_READY.',
                permission: P.read, module: M, resource_type: R, input: boardIdInput, read_only: true,
                handler: (ctx, { board_id }) => this.collab.listFrames(ctx, board_id),
            },
            {
                name: 'boards_frame_status_set', description: 'Set a frame\'s dev status (DRAFT, IN_REVIEW, READY_FOR_DEV, DONE) and optionally link a Task (task_id; null unlinks). Needs the Editor role.',
                permission: P.update, module: M, resource_type: R, input: boardIdInput.merge(z.object({ node_id: z.string().min(1).max(64) })).merge(SetFrameStatusSchema), read_only: false,
                handler: (ctx, { board_id, node_id, ...dto }) => this.collab.setFrameStatus(ctx, board_id, node_id, dto),
            },
            {
                name: 'boards_libraries_list', description: 'Published component libraries of the organization (assets: components, component sets, styles, variable collections). Guests and service accounts see only libraries of boards they can open. With board_id: also whether that board uses each and whether an update is available.',
                permission: P.read, module: M, resource_type: R, input: z.object({ board_id: z.string().uuid().optional() }), read_only: true,
                handler: (ctx, { board_id }) => this.collab.listLibraries(ctx, board_id),
            },
            {
                name: 'boards_library_publishable', description: 'What a board can publish as a library: its components, component sets, styles and variable collections, and its current library (if any). Viewer role.',
                permission: P.read, module: M, resource_type: R, input: boardIdInput, read_only: true,
                handler: (ctx, { board_id }) => this.collab.publishable(ctx, board_id),
            },
            {
                name: 'boards_library_archive', description: 'Archive (archived=true) or restore a published library. An archived library takes no new subscribers or inserts; boards that use it keep their instances. Needs boards.libraries.manage and the Editor role on the library\'s board.',
                permission: LIBRARIES_PERM, module: M, resource_type: 'board_library', input: z.object({ library_id: z.string().uuid(), archived: z.boolean().default(true) }), read_only: false,
                handler: (ctx, { library_id, archived }) => this.collab.archiveLibrary(ctx, library_id, archived),
            },
            {
                name: 'boards_library_publish', description: 'Publish a board\'s components, styles and variable collections as a new library version (name, description, notes). Subscribers get "Updates available". Needs boards.libraries.manage and the Editor role.',
                permission: LIBRARIES_PERM, module: M, resource_type: R, input: boardIdInput.merge(PublishLibrarySchema), read_only: false,
                handler: (ctx, { board_id, ...dto }) => this.collab.publish(ctx, board_id, dto),
            },
            {
                name: 'boards_library_use', description: 'Start (use=true) or stop using a library on a board. Needs the Editor role.',
                permission: P.update, module: M, resource_type: R, input: boardIdInput.merge(z.object({ library_id: z.string().uuid(), use: z.boolean().default(true) })), read_only: false,
                handler: (ctx, { board_id, library_id, use }) => this.collab.subscribe(ctx, board_id, library_id, use),
            },
            {
                name: 'boards_library_insert', description: 'Insert library assets into a board that uses the library: components become instances at x/y on page_key; styles and variable collections are added for use. asset_keys from boards_libraries_list. Needs the Editor role.',
                permission: P.update, module: M, resource_type: R, input: boardIdInput.merge(z.object({ library_id: z.string().uuid() })).merge(LibraryInsertSchema), read_only: false,
                handler: (ctx, { board_id, library_id, ...dto }) => this.collab.insert(ctx, board_id, library_id, dto),
            },
            {
                name: 'boards_library_updates', description: 'Pending library updates of a board with per-asset changes (added, modified, renamed, removed).',
                permission: P.read, module: M, resource_type: R, input: boardIdInput, read_only: true,
                handler: (ctx, { board_id }) => this.collab.updates(ctx, board_id),
            },
            {
                name: 'boards_library_accept_update', description: 'Accept the latest version of a library on a board (all assets, or asset_keys); instances update in place and keep overrides. Needs the Editor role.',
                permission: P.update, module: M, resource_type: R, input: boardIdInput.merge(z.object({ library_id: z.string().uuid() })).merge(LibraryUpdateSchema), read_only: false,
                handler: (ctx, { board_id, library_id, ...dto }) => this.collab.acceptUpdate(ctx, board_id, library_id, dto),
            },
            {
                name: 'boards_votes_list', description: 'Voting sessions of a board: open votes (my remaining votes) and closed ones with results per node.',
                permission: P.read, module: M, resource_type: R, input: boardIdInput, read_only: true,
                handler: (ctx, { board_id }) => this.collab.listVotes(ctx, board_id),
            },
            {
                name: 'boards_vote_start', description: 'Start a time-boxed vote on a board (votes_per_person, anonymous, duration_s). One vote at a time. Needs the Editor role (facilitator).',
                permission: P.read, module: M, resource_type: R, input: boardIdInput.merge(StartVoteSchema), read_only: false,
                handler: (ctx, { board_id, ...dto }) => this.collab.startVote(ctx, board_id, dto),
            },
            {
                name: 'boards_vote_cast', description: 'Add (delta 1) or take back (delta -1) a vote on a sticky or layer in an open vote. Needs boards.comments.create and the Commenter role.',
                permission: P.comment, module: M, resource_type: R, input: boardIdInput.merge(z.object({ session_id: z.string().uuid() })).merge(CastVoteSchema), read_only: false,
                handler: (ctx, { board_id, session_id, ...dto }) => this.collab.cast(ctx, board_id, session_id, dto),
            },
            {
                name: 'boards_vote_close', description: 'End a vote and reveal its results. Needs the Editor role (facilitator).',
                permission: P.read, module: M, resource_type: R, input: boardIdInput.merge(z.object({ session_id: z.string().uuid() })), read_only: false,
                handler: (ctx, { board_id, session_id }) => this.collab.closeVote(ctx, board_id, session_id),
            },
            {
                name: 'boards_facilitation_get', description: 'Facilitation state of a board: timer, spotlight, private mode, lock and hidden cursors.',
                permission: P.read, module: M, resource_type: R, input: boardIdInput, read_only: true,
                handler: (ctx, { board_id }) => this.collab.getFacilitation(ctx, board_id),
            },
            {
                name: 'boards_facilitation_set', description: 'Change facilitation on a board: timer {action start|pause|resume|stop|add}, spotlight (null ends), private_mode, locked (only the owner and you can edit), hide_cursors. Needs the Editor role.',
                permission: P.read, module: M, resource_type: R, input: boardIdInput.merge(FacilitationSchema), read_only: false,
                handler: (ctx, { board_id, ...dto }) => this.collab.setFacilitation(ctx, board_id, dto),
            },
        ]);
    }
}
