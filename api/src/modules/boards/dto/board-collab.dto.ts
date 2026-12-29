import { z } from 'zod';

const nodeId = z.string().min(1).max(64);
const pageKey = z.string().min(1).max(64);

// --- Design review (21 §11 "Design review") ---
export const CreateReviewSchema = z.object({
    title: z.string().trim().min(1).max(200),
    message: z.string().trim().max(4000).optional(),
    page_key: pageKey.optional(),
    node_ids: z.array(nodeId).min(1).max(50),
    reviewer_membership_ids: z.array(z.string().uuid()).min(1).max(30),
    due_at: z.coerce.date().optional(),
});
export type CreateReviewDto = z.infer<typeof CreateReviewSchema>;

export const ReviewDecisionSchema = z.object({
    node_id: nodeId.optional().describe('Frame to decide on; omitted = every frame of the review'),
    decision: z.enum(['APPROVED', 'CHANGES_REQUESTED']),
    note: z.string().trim().max(4000).optional(),
});
export type ReviewDecisionDto = z.infer<typeof ReviewDecisionSchema>;

export const ReviewListQuerySchema = z.object({ status: z.enum(['OPEN', 'APPROVED', 'CHANGES_REQUESTED', 'CANCELLED', 'all']).default('all') });
export type ReviewListQuery = z.infer<typeof ReviewListQuerySchema>;

// --- Frame dev status (21 §7 Inspect) ---
export const SetFrameStatusSchema = z.object({
    status: z.enum(['DRAFT', 'IN_REVIEW', 'READY_FOR_DEV', 'DONE']),
    name: z.string().trim().max(200).optional(),
    page_key: pageKey.optional(),
    task_id: z.string().uuid().nullable().optional().describe('Link a Task (06); null unlinks'),
});
export type SetFrameStatusDto = z.infer<typeof SetFrameStatusSchema>;

// --- Libraries (21 §7) ---
export const PublishLibrarySchema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(2000).optional(),
    notes: z.string().trim().max(2000).optional().describe('What changed in this version'),
});
export type PublishLibraryDto = z.infer<typeof PublishLibrarySchema>;

export const LibraryInsertSchema = z.object({
    asset_keys: z.array(z.string().min(1).max(200)).min(1).max(50),
    page_key: pageKey.optional(),
    x: z.number().finite().optional(),
    y: z.number().finite().optional(),
});
export type LibraryInsertDto = z.infer<typeof LibraryInsertSchema>;

export const LibraryUpdateSchema = z.object({ asset_keys: z.array(z.string().min(1).max(200)).max(200).optional() });
export type LibraryUpdateDto = z.infer<typeof LibraryUpdateSchema>;

// --- Voting (21 §5) ---
export const StartVoteSchema = z.object({
    title: z.string().trim().min(1).max(200).default('Vote'),
    page_key: pageKey.optional(),
    votes_per_person: z.number().int().min(1).max(20).default(3),
    anonymous: z.boolean().default(false),
    duration_s: z.number().int().min(30).max(24 * 3600).optional(),
});
export type StartVoteDto = z.infer<typeof StartVoteSchema>;

export const CastVoteSchema = z.object({ node_id: nodeId, delta: z.union([z.literal(1), z.literal(-1)]).default(1) });
export type CastVoteDto = z.infer<typeof CastVoteSchema>;

// --- Facilitation (21 §5) ---
export const FacilitationSchema = z.object({
    timer: z.union([
        z.object({ action: z.literal('start'), duration_s: z.number().int().min(5).max(4 * 3600) }),
        z.object({ action: z.enum(['pause', 'resume', 'stop']) }),
        z.object({ action: z.literal('add'), seconds: z.number().int().min(-3600).max(3600) }),
    ]).optional(),
    spotlight: z.object({ peer_id: z.string().max(100).optional() }).nullable().optional().describe('Everyone follows the caller (null ends it)'),
    private_mode: z.boolean().optional().describe('Sticky notes of others hidden until revealed'),
    locked: z.boolean().optional().describe('Only facilitators (Editor+) can edit'),
    hide_cursors: z.boolean().optional(),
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
