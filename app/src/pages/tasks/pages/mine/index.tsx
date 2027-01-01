import { usePageMetadata } from "@/hooks/use-page-metadata";
import { TaskListView } from "@/pages/tasks/components/task-list-view";

/**
 * /tasks — tasks assigned to me (primary or additional assignee), with the same toolbar as /tasks/all: Filter menu, project
 * picker and Display menu (layout, grouping, ordering, completed, sub-tasks, properties). Sub-tasks nest under their parent.
 * @perm VIEW tasks.tasks.read · create tasks.tasks.create · bulk tasks.bulk.execute · move (board) tasks.tasks.update
 * @api GET /tasks?mine=true · GET /tasks/board?mine=true
 * @states loading · empty ("Nothing assigned to you") · error
 */
export default function MyTasksPage() {
    usePageMetadata({ title: "My tasks" });
    return (
        <TaskListView
            title="My tasks"
            fixed={MINE}
            omitFilters={["assignee"]}
            omitGroups={["assignee"]}
            emptyTitle="Nothing assigned to you"
            emptyDescription="Tasks assigned to you across every team and project appear here. Press C to create a task."
        />
    );
}

const MINE = { mine: true };
