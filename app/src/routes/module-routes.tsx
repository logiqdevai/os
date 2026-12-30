import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import MessagesSkeleton from "@/pages/messages/components/messages-skeleton";

/**
 * One entry per product area. Each `pages/<area>/routes.tsx` default-exports a component that renders its own
 * nested <Routes> (paths relative to the area). Lazy-loaded so every area is its own chunk. One line per area.
 * `Fallback` is shown while the area's code loads (default: the generic page skeleton); give one when the area's layout
 * differs from a plain page, so the placeholder matches what appears.
 */
export const MODULE_ROUTES: { path: string; Component: LazyExoticComponent<ComponentType>; Fallback?: ComponentType }[] = [
    { path: "home/*", Component: lazy(() => import("@/pages/home/routes")) },
    { path: "projects/*", Component: lazy(() => import("@/pages/projects/routes")) },
    { path: "tasks/*", Component: lazy(() => import("@/pages/tasks/routes")) },
    { path: "time/*", Component: lazy(() => import("@/pages/time/routes")) },
    { path: "calendar/*", Component: lazy(() => import("@/pages/calendar/routes")) },
    { path: "crm/*", Component: lazy(() => import("@/pages/crm/routes")) },
    { path: "proposals/*", Component: lazy(() => import("@/pages/proposals/routes")) },
    { path: "contracts/*", Component: lazy(() => import("@/pages/contracts/routes")) },
    { path: "client-portal/*", Component: lazy(() => import("@/pages/client-portal/routes")) },
    { path: "messages/*", Component: lazy(() => import("@/pages/messages/routes")), Fallback: MessagesSkeleton },
    { path: "support/*", Component: lazy(() => import("@/pages/support/routes")) },
    { path: "campaigns/*", Component: lazy(() => import("@/pages/campaigns/routes")) },
    { path: "billing/*", Component: lazy(() => import("@/pages/billing/routes")) },
    { path: "expenses/*", Component: lazy(() => import("@/pages/expenses/routes")) },
    { path: "people/*", Component: lazy(() => import("@/pages/people/routes")) },
    { path: "docs/*", Component: lazy(() => import("@/pages/docs/routes")) },
    { path: "boards/*", Component: lazy(() => import("@/pages/boards/routes")) },
    { path: "files/*", Component: lazy(() => import("@/pages/files/routes")) },
    { path: "notifications/*", Component: lazy(() => import("@/pages/notifications/routes")) },
    { path: "automation/*", Component: lazy(() => import("@/pages/automation/routes")) },
    { path: "admin/*", Component: lazy(() => import("@/pages/admin/routes")) },
    { path: "settings/*", Component: lazy(() => import("@/pages/settings/routes")) },
    { path: "search/*", Component: lazy(() => import("@/pages/search/routes")) },
];
