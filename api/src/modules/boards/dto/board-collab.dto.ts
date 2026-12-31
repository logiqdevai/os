import { z } from 'zod';

const nodeId = z.string().min(1).max(64);
const pageKey = z.string().min(1).max(64);

// --- Design review (21 §11 "Design review") ---
export const CreateReviewSchema = z.object({
    title: z.string().trim().min(1).max(200).describe('Title of the review, shown to reviewers.'),
    message: z.string().trim().max(4000).optional().describe('Note to the reviewers.'),
    page_key: pageKey.optional().describe('Page the frames are on.'),
    node_ids: z.array(nodeId).min(1).max(50).describe('Frames to review (1–50 node IDs). Duplicates are removed.'),
    reviewer_membership_ids: z.array(z.string().uuid()).min(1).max(30).describe('Membership IDs of the reviewers (1–30). IDs outside the organization are dropped.'),
    due_at: z.coerce.date().optional().meta({ description: 'When the review is due (ISO 8601 date-time).', example: '2027-01-15T17:00:00Z' }),
});
export type CreateReviewDto = z.infer<typeof CreateReviewSchema>;

export const ReviewDecisionSchema = z.object({
    node_id: nodeId.optional().describe('Frame to decide on; omitted = every frame of the review'),
    decision: z.enum(['APPROVED', 'CHANGES_REQUESTED']).describe('`APPROVED` or `CHANGES_REQUESTED`.'),
    note: z.string().trim().max(4000).optional().describe('Comment that goes with the decision; sent to the requester.'),
});
export type ReviewDecisionDto = z.infer<typeof ReviewDecisionSchema>;

export const ReviewListQuerySchema = z.object({ status: z.enum(['OPEN', 'APPROVED', 'CHANGES_REQUESTED', 'CANCELLED', 'all']).default('all').describe('Only reviews with this status, or `all`.') });
export type ReviewListQuery = z.infer<typeof ReviewListQuerySchema>;

// --- Frame dev status (21 §7 Inspect) ---
export const SetFrameStatusSchema = z.object({
    status: z.enum(['DRAFT', 'IN_REVIEW', 'READY_FOR_DEV', 'DONE']).describe('New dev status. `READY_FOR_DEV` fingerprints the frame so later changes show as `CHANGED_AFTER_READY`.'),
    name: z.string().trim().max(200).optional().describe('Frame name shown in status lists.'),
    page_key: pageKey.optional().describe('Page the frame is on.'),
    task_id: z.string().uuid().nullable().optional().describe('Link a task to the frame; null unlinks'),
});
export type SetFrameStatusDto = z.infer<typeof SetFrameStatusSchema>;

// --- Libraries (21 §7) ---
export const PublishLibrarySchema = z.object({
    name: z.string().trim().min(1).max(120).optional().describe('Library name. Defaults to the current name, or the board title on the first publish.'),
    description: z.string().trim().max(2000).optional().describe('Library description.'),
    notes: z.string().trim().max(2000).optional().describe('What changed in this version'),
});
export type PublishLibraryDto = z.infer<typeof PublishLibrarySchema>;

export const LibraryInsertSchema = z.object({
    asset_keys: z.array(z.string().min(1).max(200)).min(1).max(50).describe('Keys of the assets to insert (1–50), as listed in the library `assets`.'),
    page_key: pageKey.optional().describe('Page to insert on. Defaults to the first page.'),
    x: z.number().finite().optional().describe('Horizontal position of the inserted assets.'),
    y: z.number().finite().optional().describe('Vertical position of the inserted assets.'),
});
export type LibraryInsertDto = z.infer<typeof LibraryInsertSchema>;

export const LibraryUpdateSchema = z.object({ asset_keys: z.array(z.string().min(1).max(200)).max(200).optional().describe('Only update these assets. Omit to update every asset.') });
export type LibraryUpdateDto = z.infer<typeof LibraryUpdateSchema>;

// --- Voting (21 §5) ---
export const StartVoteSchema = z.object({
    title: z.string().trim().min(1).max(200).default('Vote').describe('What people vote on.'),
    page_key: pageKey.optional().describe('Page the vote is about.'),
    votes_per_person: z.number().int().min(1).max(20).default(3).describe('Votes each person can place (1–20).'),
    anonymous: z.boolean().default(false).describe('Hide who voted for what, also in the results.'),
    duration_s: z.number().int().min(30).max(24 * 3600).optional().describe('End the vote automatically after this many seconds (30 to 86400). Omit to end it manually.'),
});
export type StartVoteDto = z.infer<typeof StartVoteSchema>;

export const CastVoteSchema = z.object({
    node_id: nodeId.describe('Sticky note or layer to vote on.'),
    delta: z.union([z.literal(1), z.literal(-1)]).default(1).describe('`1` adds a vote, `-1` takes one back.'),
});
export type CastVoteDto = z.infer<typeof CastVoteSchema>;

// --- Facilitation (21 §5) ---
export const FacilitationSchema = z.object({
    timer: z.union([
        z.object({ action: z.literal('start'), duration_s: z.number().int().min(5).max(4 * 3600).describe('Timer length in seconds (5 to 14400).') }),
        z.object({ action: z.enum(['pause', 'resume', 'stop']) }),
        z.object({ action: z.literal('add'), seconds: z.number().int().min(-3600).max(3600).describe('Seconds to add to the timer; negative values take time off.') }),
    ]).optional().describe('Timer action: `start`, `pause`, `resume`, `add` or `stop`.'),
    spotlight: z.object({ peer_id: z.string().max(100).optional().describe('Your tab, so others follow that view.') }).nullable().optional().describe('Everyone follows the caller (null ends it)'),
    private_mode: z.boolean().optional().describe('Sticky notes of others hidden until revealed'),
    locked: z.boolean().optional().describe('Lock editing: only the owner and the facilitator who locked the board can edit until it is unlocked.'),
    hide_cursors: z.boolean().optional().describe('Hide the cursors of other people.'),
});
export type FacilitationDto = z.infer<typeof FacilitationSchema>;

/** Stored in `boards.facilitation`. */
export interface FacilitationState {
    timer: { ends_at: string | null; duration_s: number; paused_left_s: number | null; started_by: string | null } | null;
    spotlight: { membership_id: string | null; peer_id: string | null; name: string | null; started_at: string } | null;
    private_mode: boolean;
    locked: boolean;
    locked_by: string | null;
    hide_cursors: boolean;
}
