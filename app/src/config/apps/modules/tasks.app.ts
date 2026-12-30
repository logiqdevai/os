import { ChartColumn, List, ListTodo, RefreshCw, Rocket, Settings, SquareCheck, Trash2, Users } from "lucide-react";
import type { AppDefinition } from "../app.types";
import { TaskSavedViewsNav } from "@/pages/tasks/components/saved-views-nav";

export const tasksApp: AppDefinition = {
    id: "tasks",
    label: "Tasks",
    icon: SquareCheck,
    basePath: "/tasks",
    module: "TASKS",
    viewPermissions: ["tasks.tasks.read"],
    newAction: { label: "New task", to: "/tasks/new", permission: "tasks.tasks.create" },
    nav: [
        { items: [
            { label: "My tasks", to: "/tasks", icon: ListTodo, end: true },
            { label: "All tasks", to: "/tasks/all", icon: List },
            { label: "Cycles", to: "/tasks/cycles", icon: RefreshCw },
            { label: "Releases", to: "/tasks/releases", icon: Rocket },
            { label: "Workload", to: "/tasks/workload", icon: Users, permissions: ["tasks.workload.read"] },
            { label: "Reports", to: "/tasks/reports", icon: ChartColumn, permissions: ["tasks.tasks.read"] },
            { label: "Trash", to: "/tasks/trash", icon: Trash2, permissions: ["tasks.tasks.delete", "tasks.trash.manage"] },
        ] },
        { items: [
            { label: "Setup", to: "/tasks/settings", icon: Settings, permissions: ["tasks.workflows.manage"] },
        ] },
    ],
    /** Saved views (SavedView entity TASK) — personal, team and organization. */
    navExtra: TaskSavedViewsNav,
};
