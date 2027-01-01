import { useParams } from "react-router-dom";
import { Page, PageHeader } from "@/components/ui/page";
import { TaskDetailView } from "@/pages/tasks/components/task-detail-view";
import { Routes } from "@/routes/routes";

/**
 * /tasks/:identifier (e.g. /tasks/WEB-142) — full task page.
 * @perm VIEW tasks.tasks.read · @api GET /tasks/:key
 * @states loading · not found / no access · error
 */
export default function TaskDetailPage() {
    const { identifier } = useParams();
    return (
        <Page width="wide">
            <PageHeader title="" documentTitle={identifier} back={{ to: Routes.tasks.root, label: "Tasks" }} className="mb-2" />
            {identifier && <TaskDetailView taskKey={identifier} />}
        </Page>
    );
}
