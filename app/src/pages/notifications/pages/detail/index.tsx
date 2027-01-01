import { useParams } from "react-router-dom";
import { Page, PageHeader } from "@/components/ui/page";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import { useNotification } from "@/features/notifications/hooks/use-notifications";
import { NotificationBadges, NotificationDetail, NotificationStateActions, useMarkReadOnView } from "@/components/notifications/notification-detail";
import { Routes } from "@/routes/routes";

/**
 * /notifications/:id — one of my notifications (404 for anyone else's, never 403). Same content as the app bar modal
 * (components/notifications/notification-detail).
 * @api GET /notifications/:id · PATCH /notifications/:id · POST /notifications/:id/actions
 * @states loading · not found / expired · error
 */
export default function NotificationDetailPage() {
    const { id } = useParams();
    const q = useNotification(id);
    useMarkReadOnView(q.data);

    if (q.isLoading) return <PageSkeleton />;
    if (q.error || !q.data) return <Page><PageHeader title="Notification" back={{ to: Routes.notifications.root, label: "Inbox" }} /><ErrorState error={q.error} onRetry={() => q.refetch()} /></Page>;

    const n = q.data;
    return (
        <Page width="narrow">
            <PageHeader
                back={{ to: Routes.notifications.root, label: "Inbox" }}
                title={n.title}
                documentTitle="Notification"
                meta={<NotificationBadges n={n} />}
                actions={<NotificationStateActions n={n} />}
            />
            <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
                <NotificationDetail n={n} />
            </div>
        </Page>
    );
}
