import { CalendarRange, Flag, Folder, LayoutDashboard, Settings, Trash2, TriangleAlert, Users } from "lucide-react";
import type { AppDefinition } from "../app.types";

export const projectsApp: AppDefinition = {
    id: "projects",
    label: "Projects",
    icon: Folder,
    basePath: "/projects",
    module: "PROJECTS",
    viewPermissions: ["projects.projects.read"],
    newAction: { label: "New project", to: "/projects/new", permission: "projects.projects.create" },
    separatorBefore: true,
    nav: [
        { items: [
            { label: "Overview", to: "/projects/overview", icon: LayoutDashboard },
            { label: "All projects", to: "/projects", icon: Folder, end: true },
            { label: "Timeline", to: "/projects/timeline", icon: CalendarRange },
            { label: "Milestones", to: "/projects/milestones", icon: Flag },
            { label: "RAID log", to: "/projects/raid", icon: TriangleAlert },
            { label: "Workload", to: "/projects/workload", icon: Users, permissions: ["projects.portfolio.read", "projects.members.manage"] },
            { label: "Trash", to: "/projects/trash", icon: Trash2, permissions: ["projects.projects.delete", "projects.projects.update", "projects.milestones.manage", "projects.workstreams.manage", "projects.deliverables.manage", "projects.risks.manage", "projects.issues.manage", "projects.status_updates.publish", "projects.change_requests.manage", "projects.trash.manage"] },
        ] },
        { items: [
            { label: "Setup", to: "/projects/settings", icon: Settings, permissions: ["projects.settings.manage"] },
        ] },
    ],
};
