/** Module 21 Boards — shapes returned by api/src/modules/boards. */

export const BoardKinds = { WHITEBOARD: "WHITEBOARD", DIAGRAM: "DIAGRAM", DESIGN: "DESIGN" } as const;
export type BoardKind = (typeof BoardKinds)[keyof typeof BoardKinds];

export type BoardRole = "OWNER" | "EDITOR" | "COMMENTER" | "VIEWER";
export type BoardShareRole = Exclude<BoardRole, "OWNER">;
export type BoardGeneralAccess = "RESTRICTED" | "ORGANIZATION";
export type BoardPrincipalType = "MEMBER" | "TEAM" | "BRANCH" | "PROJECT" | "SERVICE_ACCOUNT";
export type BoardVisibility = "private" | "shared" | "organization";
export type BoardTab = "mine" | "shared" | "favorites" | "recent" | "trash" | "templates" | "all";
/** Narrows the Shared tab: shared with me, or public to the organization. */
export type BoardSharedAccess = "all" | "direct" | "organization";
export type BoardVersionKind = "AUTO" | "NAMED" | "RESTORE";

export interface BoardMember {
    id: string;
    job_title: string | null;
    user: { id: string; email: string; display_name: string | null; first_name: string | null; last_name: string | null; profile_photo_url?: string | null };
}

export interface BoardCapabilities {
    role: BoardRole | null;
    break_glass: boolean;
    can_view: boolean;
    can_edit: boolean;
    can_comment: boolean;
    can_share: boolean;
    can_export: boolean;
    can_duplicate: boolean;
    can_delete: boolean;
    can_manage: boolean;
}

export interface BoardSpaceRef { id: string; name: string; icon: string | null; color: string | null }

export interface BoardSummary {
    id: string;
    title: string;
    description: string | null;
    kind: BoardKind;
    owner: BoardMember | null;
    my_role: BoardRole | null;
    visibility: BoardVisibility;
    general_access: BoardGeneralAccess;
    general_access_role: BoardRole;
    share_count: number;
    is_favorite: boolean;
    is_template: boolean;
    template_category: string | null;
    space: BoardSpaceRef | null;
    folder_id: string | null;
    project_id: string | null;
    preview_svg: string | null;
    has_preview: boolean;
    last_edited_at: string | null;
    last_edited_by: BoardMember | null;
    last_viewed_at: string | null;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
}

export interface BoardPage { page_key: string; name: string; sort_order: number }

export interface BoardDetail extends Omit<BoardSummary, "preview_svg" | "has_preview" | "last_viewed_at"> {
    project_default_role: BoardRole | null;
    general_access_branch_id: string | null;
    editors_can_share: boolean;
    viewers_can_export: boolean;
    viewers_can_duplicate: boolean;
    hand_drawn: boolean;
    pages: BoardPage[];
    document_epoch: number;
    document_bytes: number;
    engine_version: string;
    pending_access_requests: number;
    organization_wide_allowed: boolean;
    capabilities: BoardCapabilities;
}

export interface Paginated<T> { data: T[]; total: number; page: number; limit: number }

export interface BoardTemplate { key: string; name: string; description: string; kind: BoardKind; category: string; icon?: string }
export interface OrgBoardTemplate { id: string; title: string; description: string | null; kind: BoardKind; template_category: string | null; preview_svg: string | null }
export interface BoardTemplates { builtin: BoardTemplate[]; organization: OrgBoardTemplate[] }

export interface CreateBoardDto {
    title: string;
    description?: string | null;
    kind?: BoardKind;
    template?: string;
    space_id?: string | null;
    folder_id?: string | null;
    project_id?: string | null;
}
export type UpdateBoardDto = Partial<Pick<BoardDetail, "title" | "description" | "kind" | "folder_id" | "project_id" | "editors_can_share" | "viewers_can_export" | "viewers_can_duplicate" | "hand_drawn" | "is_template" | "template_category">> & { space_id?: string | null };

export interface BoardShare {
    id: string;
    principal_type: BoardPrincipalType;
    principal_id: string;
    role: BoardShareRole;
    expires_at: string | null;
    created_at: string;
    member: BoardMember | null;
    name: string;
}
export interface BoardSharing {
    owner: BoardMember | null;
    general_access: BoardGeneralAccess;
    general_access_role: BoardRole;
    general_access_branch_id: string | null;
    editors_can_share: boolean;
    can_share: boolean;
    shares: BoardShare[];
}
export interface BoardAccessRequest {
    id: string;
    board_id: string;
    requester_membership_id: string;
    requester: BoardMember | null;
    message: string | null;
    requested_role: BoardShareRole;
    created_at: string;
}
export interface BoardDirectory {
    members: BoardMember[];
    teams: { id: string; name: string }[];
    branches: { id: string; name: string }[];
    projects: { id: string; name: string }[];
}

export interface BoardCommentReaction { emoji: string; count: number; mine: boolean }
export interface BoardComment {
    id: string;
    body: string;
    page_key: string | null;
    node_id: string | null;
    x: number | null;
    y: number | null;
    mentions: string[];
    author: BoardMember | null;
    is_agent: boolean;
    resolved_at: string | null;
    resolved_by: BoardMember | null;
    task_id: string | null;
    edited_at: string | null;
    created_at: string;
    reactions: BoardCommentReaction[];
    replies?: BoardComment[];
}

export interface BoardVersion {
    id: string;
    kind: BoardVersionKind;
    name: string | null;
    description: string | null;
    byte_size: number;
    created_at: string;
    expires_at: string | null;
    created_by: BoardMember | null;
}
export interface BoardVersionPreview { id: string; name: string | null; kind: BoardVersionKind; created_at: string; pages: { id: string; name: string }[]; svg: string | null }

export interface BoardSpace {
    id: string;
    name: string;
    description: string | null;
    icon: string | null;
    color: string | null;
    default_role: BoardRole;
    archived_at: string | null;
    board_count: number;
    member_count: number;
    created_at: string;
}
export interface BoardSpaceMember { id: string; principal_type: BoardPrincipalType; principal_id: string; role: BoardRole; member: BoardMember | null; name: string }
export interface BoardFolder { id: string; name: string; space_id: string | null; parent_id: string | null; sort_order: number }
export interface BoardSpaceDetail extends Omit<BoardSpace, "board_count" | "member_count"> { can_manage: boolean; members: BoardSpaceMember[]; folders: BoardFolder[] }

export interface BoardSettings {
    allow_organization_wide_boards: boolean;
    default_general_access: BoardGeneralAccess;
    default_general_access_role: BoardRole;
    checkpoint_retention_days: number;
    max_board_bytes: number;
    max_editors_per_board: number;
}

/** 21 §15 — export formats (API `ExportSchema`). CODE = Tailwind JSX (plain JSX with `code: "jsx"`), TOKENS = W3C design tokens JSON. */
export type BoardExportFormat = "FIG" | "SVG" | "PNG" | "JPG" | "WEBP" | "PDF" | "PPTX" | "DRAWIO" | "HTML" | "CODE" | "TOKENS";
/** 21 §15 — import formats (API `ImportSchema`). */
export type BoardImportFormat = "FIG" | "SKETCH" | "PEN" | "DRAWIO" | "EXCALIDRAW" | "SVG" | "MERMAID" | "CSV";
/** Text formats that can be sent inline (`importBoardText`). */
export type BoardTextImportFormat = Exclude<BoardImportFormat, "FIG" | "SKETCH">;
/** Formats that can be added to an open board (`board_id`); the others always create a new board. */
export const BOARD_IMPORT_INTO_FORMATS: readonly BoardImportFormat[] = ["SVG", "MERMAID", "CSV", "EXCALIDRAW"];
/** File extensions the upload endpoint recognises (for the file picker `accept`). */
export const BOARD_IMPORT_ACCEPT = ".fig,.sketch,.pen,.drawio,.dio,.xml,.excalidraw,.svg,.csv,.mmd,.mermaid";
export interface BoardExportOptions { id: string; format: BoardExportFormat; page?: string; node?: string; /** PNG / JPG / WEBP: 0.5–4 */ scale?: number; /** JPG / WEBP: 1–100 */ quality?: number; code?: "tailwind" | "jsx" }

export interface BoardExportResult { job_id: string; document_id: string; download_path: string; filename: string; size_bytes: number; expires_at: string; warnings?: string[] }
export interface BoardImportResult { job_id: string; board_id: string; format: string; report: Record<string, unknown> }

/** Live room (21 §9). */
export interface RoomPeer { peer: string; membership_id: string; name?: string | null; color?: string | null; peer_id?: string; role?: BoardRole }
export interface RoomJoinResult { role: BoardRole | null; can_edit: boolean; can_comment: boolean; epoch: number; state_vector: string; peers: RoomPeer[] }
export interface RoomMessageEvent { board_id: string; from: string; ns: string; data: string; to?: string | null }
export interface RoomPeerEvent { board_id: string; peer: string; joined: boolean; member?: { membership_id: string; name?: string | null; color?: string | null; peer_id?: string } }
export interface BoardChangedEvent { board_id: string; kind: "metadata" | "access" | "deleted" | "reload" | "reviews" | "frames" | "votes" | "facilitation" | "libraries" }
