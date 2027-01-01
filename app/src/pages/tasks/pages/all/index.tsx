import { usePageMetadata } from "@/hooks/use-page-metadata";
import { TaskListView } from "@/pages/tasks/components/task-list-view";

/**
 * /tasks/all — every task the caller can see (Linear-style): list (sub-tasks nested under their parent) or board, filters,
 * grouping, ordering and visible properties, all in the URL (shareable). Saved views (SavedView entity TASK) store that URL
 * query and are also listed in the Tasks context panel. `archived=1` is the archived view (list only).
 * @perm VIEW tasks.tasks.read · bulk tasks.bulk.execute · move (board) tasks.tasks.update · restore tasks.tasks.archive · share views platform.saved_views.manage_shared
 * @api GET /tasks (archived=true) · GET /tasks/board · POST /tasks/:id/move · GET/POST/PATCH/DELETE /saved-views?entity_type=TASK
 * @states loading · empty-filtered (with clear filters) · error
 */
export default function AllTasksPage() {
    usePageMetadata({ title: "Tasks" });
    return <TaskListView title="Tasks" savedViews emptyTitle="No open tasks" />;
}
