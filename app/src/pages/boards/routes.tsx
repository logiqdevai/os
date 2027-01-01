import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { RequirePermission } from "@/components/access/can";
import { Routes as AppRoutes } from "@/routes/routes";

const BoardsListPage = lazy(() => import("./pages/list"));
const BoardEditorPage = lazy(() => import("./pages/editor"));
const BoardSpacesPage = lazy(() => import("./pages/spaces"));
const BoardSpaceDetailPage = lazy(() => import("./pages/space-detail"));
const BoardSettingsPage = lazy(() => import("./pages/settings"));

const READ = "boards.boards.read";

/** /boards/* — module 21. Each route is gated by its VIEW permission; board roles are checked by the API. */
export default function BoardsRoutes() {
    return (
        <Routes>
            <Route index element={<RequirePermission permission={READ}><BoardsListPage tab="recent" /></RequirePermission>} />
            <Route path="mine" element={<RequirePermission permission={READ}><BoardsListPage tab="mine" /></RequirePermission>} />
            <Route path="shared" element={<RequirePermission permission={READ}><BoardsListPage tab="shared" /></RequirePermission>} />
            {/* Shared and Organization were one list in two places: the old link opens the Shared list filtered to the organization. */}
            <Route path="organization" element={<Navigate to={`${AppRoutes.boards.shared}?access=organization`} replace />} />
            <Route path="favorites" element={<RequirePermission permission={READ}><BoardsListPage tab="favorites" /></RequirePermission>} />
            <Route path="templates" element={<RequirePermission permission={READ}><BoardsListPage tab="templates" /></RequirePermission>} />
            <Route path="trash" element={<RequirePermission permission={READ}><BoardsListPage tab="trash" /></RequirePermission>} />
            <Route path="spaces" element={<RequirePermission permission={READ}><BoardSpacesPage /></RequirePermission>} />
            <Route path="spaces/:id" element={<RequirePermission permission={READ}><BoardSpaceDetailPage /></RequirePermission>} />
            <Route path="settings" element={<RequirePermission permission="boards.settings.manage"><BoardSettingsPage /></RequirePermission>} />
            <Route path=":id" element={<RequirePermission permission={READ}><BoardEditorPage /></RequirePermission>} />
        </Routes>
    );
}
