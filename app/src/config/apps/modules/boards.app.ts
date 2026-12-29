import { Clock, Folders, LayoutTemplate, PenTool, Settings, Share2, Star, Trash2, User, Users } from "lucide-react";
import type { AppDefinition } from "../app.types";

/** Module 21 Boards — whiteboards, diagrams and design files. Every key below exists in api/prisma/seed/permission-catalog.ts. */
export const boardsApp: AppDefinition = {
    id: "boards",
    label: "Boards",
    icon: PenTool,
    basePath: "/boards",
    module: "BOARDS",
    viewPermissions: ["boards.boards.read"],
    newAction: { label: "New board", to: "/boards?new=1", permission: "boards.boards.create" },
    nav: [
        { items: [
            { label: "Recent", to: "/boards", icon: Clock, end: true },
            { label: "My boards", to: "/boards/mine", icon: User },
            { label: "Shared with me", to: "/boards/shared", icon: Share2 },
            { label: "Organization", to: "/boards/organization", icon: Users },
            { label: "Favorites", to: "/boards/favorites", icon: Star },
        ] },
        { label: "Library", items: [
            { label: "Spaces", to: "/boards/spaces", icon: Folders },
            { label: "Templates", to: "/boards/templates", icon: LayoutTemplate },
        ] },
        { items: [
            { label: "Trash", to: "/boards/trash", icon: Trash2 },
            { label: "Settings", to: "/boards/settings", icon: Settings, permissions: ["boards.settings.manage"] },
        ] },
    ],
};
