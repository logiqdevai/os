/** 21 §5 / §7 / §11 — reviews, frame dev status, libraries, voting and facilitation (api/src/modules/boards/board-collab.*). */

export interface BoardPersonRef { membership_id: string; name: string }

export type BoardReviewStatus = "OPEN" | "APPROVED" | "CHANGES_REQUESTED" | "CANCELLED";
export type BoardReviewDecisionKind = "APPROVED" | "CHANGES_REQUESTED";

export interface BoardReview {
    id: string;
    title: string;
    message: string | null;
    page_key: string | null;
    node_ids: string[];
    status: BoardReviewStatus;
    due_at: string | null;
    version_id: string | null;
    requested_by: BoardPersonRef | null;
    closed_at: string | null;
    created_at: string;
    reviewers: BoardPersonRef[];
    decisions: { node_id: string; reviewer: BoardPersonRef | null; decision: BoardReviewDecisionKind; note: string | null; version_id: string | null; at: string }[];
    i_am_reviewer: boolean;
}
export interface CreateBoardReviewDto { title: string; message?: string; page_key?: string; node_ids: string[]; reviewer_membership_ids: string[]; due_at?: string }
export interface BoardReviewDecisionDto { node_id?: string; decision: BoardReviewDecisionKind; note?: string }

export type BoardFrameDevStatus = "DRAFT" | "IN_REVIEW" | "READY_FOR_DEV" | "CHANGED_AFTER_READY" | "DONE";
export interface BoardFrameStatus {
    node_id: string;
    page_key: string | null;
    name: string | null;
    status: BoardFrameDevStatus;
    changed_at: string;
    set_by: BoardPersonRef | null;
    task: { id: string; title: string } | null;
}
export interface SetBoardFrameStatusDto { status: Exclude<BoardFrameDevStatus, "CHANGED_AFTER_READY">; name?: string; page_key?: string; task_id?: string | null }

export type BoardLibraryAssetType = "COMPONENT" | "COMPONENT_SET" | "STYLE" | "VARIABLE_COLLECTION";
export interface BoardLibraryAsset { key: string; type: BoardLibraryAssetType; name: string; description: string }
export interface BoardLibrary {
    id: string;
    name: string;
    description: string | null;
    board_id: string;
    board_title: string;
    latest_version: number;
    published_at: string | null;
    notes: string | null;
    assets: BoardLibraryAsset[];
    subscribed: boolean;
    accepted_version: number | null;
    update_available: boolean;
}
export interface BoardPublishable {
    library: { id: string; name: string; description: string | null; latest_version: number; archived: boolean } | null;
    components: { id: string; name: string; type: string }[];
    styles: { id: string; name: string; kind: string | null }[];
    collections: { id: string; name: string; variables: number }[];
}
export interface BoardLibraryUpdate {
    library_id: string;
    name: string;
    from_version: number;
    to_version: number;
    notes: string | null;
    published_at: string;
    changes: { kind: "added" | "modified" | "removed" | "renamed"; key: string; type: BoardLibraryAssetType; name: string; previous_name?: string }[];
}

export type BoardVoteSessionStatus = "OPEN" | "CLOSED";
export interface BoardVoteSession {
    id: string;
    title: string;
    page_key: string | null;
    votes_per_person: number;
    anonymous: boolean;
    status: BoardVoteSessionStatus;
    ends_at: string | null;
    closed_at: string | null;
    created_at: string;
    started_by: BoardPersonRef | null;
    results: { node_id: string; count: number; voters: (BoardPersonRef & { count: number })[] }[];
    voters: number;
    my_votes: { node_id: string; count: number }[];
    my_remaining: number;
}
export interface StartBoardVoteDto { title: string; page_key?: string; votes_per_person: number; anonymous: boolean; duration_s?: number }

export interface BoardFacilitation {
    timer: { ends_at: string | null; duration_s: number; paused_left_s: number | null; started_by: string | null } | null;
    spotlight: { membership_id: string | null; peer_id: string | null; name: string | null; started_at: string } | null;
    private_mode: boolean;
    locked: boolean;
    locked_by: string | null;
    hide_cursors: boolean;
    can_facilitate: boolean;
    server_time: string;
}
export type BoardFacilitationDto = Partial<{
    timer: { action: "start"; duration_s: number } | { action: "pause" | "resume" | "stop" } | { action: "add"; seconds: number };
    spotlight: { peer_id?: string } | null;
    private_mode: boolean;
    locked: boolean;
    hide_cursors: boolean;
}>;
