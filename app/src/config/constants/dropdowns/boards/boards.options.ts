import type { BoardKind, BoardRole, BoardShareRole, BoardSharedAccess, BoardTab, BoardVersionKind, BoardVisibility, BoardGeneralAccess } from "@/features/boards/interfaces/boards.interfaces";
import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** Canonical labels for Boards enums (21). */
export const BoardKindFormOptions: DropdownOption<BoardKind>[] = [
    { id: "WHITEBOARD", label: "Whiteboard" },
    { id: "DIAGRAM", label: "Diagram" },
    { id: "DESIGN", label: "Design" },
];
export const BoardKindFilterOptions: DropdownOption<BoardKind | "all">[] = [{ id: "all", label: "All kinds" }, ...BoardKindFormOptions];
export const BoardKindDescriptionOptions: { id: BoardKind; description: string }[] = [
    { id: "WHITEBOARD", description: "Sticky notes, shapes and free drawing for workshops and brainstorms." },
    { id: "DIAGRAM", description: "Flowcharts, architecture and user flows with connectors." },
    { id: "DESIGN", description: "Frames, components and screens — Figma-compatible design files." },
];

export const BoardRoleFormOptions: DropdownOption<BoardRole>[] = [
    { id: "OWNER", label: "Owner" },
    { id: "EDITOR", label: "Can edit" },
    { id: "COMMENTER", label: "Can comment" },
    { id: "VIEWER", label: "Can view" },
];
export const BoardShareRoleFormOptions = BoardRoleFormOptions.filter((o) => o.id !== "OWNER") as DropdownOption<BoardShareRole>[];

export const BoardGeneralAccessFormOptions: DropdownOption<BoardGeneralAccess>[] = [
    { id: "RESTRICTED", label: "Only people with access" },
    { id: "ORGANIZATION", label: "Everyone in the organization" },
];

export const BoardVisibilityOptions: DropdownOption<BoardVisibility>[] = [
    { id: "private", label: "Private" },
    { id: "shared", label: "Shared" },
    { id: "organization", label: "Organization" },
];

export const BoardTabOptions: DropdownOption<BoardTab>[] = [
    { id: "recent", label: "Recent" },
    { id: "mine", label: "My boards" },
    { id: "shared", label: "Shared" },
    { id: "favorites", label: "Favorites" },
    { id: "templates", label: "Templates" },
    { id: "trash", label: "Trash" },
];

/** Shared tab filter (GET /boards?tab=shared&access=). */
export const BoardSharedAccessOptions: DropdownOption<BoardSharedAccess>[] = [
    { id: "all", label: "All shared" },
    { id: "direct", label: "Shared with me" },
    { id: "organization", label: "Public to organization" },
];

export const BoardSortOptions: DropdownOption<"updated" | "created" | "title" | "viewed">[] = [
    { id: "updated", label: "Last edited" },
    { id: "viewed", label: "Last opened" },
    { id: "created", label: "Created" },
    { id: "title", label: "Name" },
];

export const BoardVersionKindOptions: DropdownOption<BoardVersionKind>[] = [
    { id: "AUTO", label: "Autosave" },
    { id: "NAMED", label: "Named version" },
    { id: "RESTORE", label: "Before restore" },
];

export const BoardCommentFilterOptions: DropdownOption<"all" | "open" | "resolved" | "mine" | "mentions">[] = [
    { id: "open", label: "Open" },
    { id: "resolved", label: "Resolved" },
    { id: "mine", label: "Mine" },
    { id: "mentions", label: "Mentions" },
    { id: "all", label: "All" },
];

export const BoardStickyColorOptions: { id: string; label: string; swatch: string }[] = [
    { id: "yellow", label: "Yellow", swatch: "#FFD966" },
    { id: "orange", label: "Orange", swatch: "#FFB066" },
    { id: "red", label: "Red", swatch: "#FF8A80" },
    { id: "pink", label: "Pink", swatch: "#F8A5D1" },
    { id: "violet", label: "Violet", swatch: "#C3A6FF" },
    { id: "blue", label: "Blue", swatch: "#8FC3FF" },
    { id: "teal", label: "Teal", swatch: "#7FDBCF" },
    { id: "green", label: "Green", swatch: "#A8E6A1" },
    { id: "gray", label: "Gray", swatch: "#D9D9D9" },
];
