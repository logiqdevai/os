import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Bell, CheckCheck, Inbox, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Can } from "@/components/access/can";
import { cn } from "@/lib/utils";
import { CountBadge } from "@/components/ui/count-badge";
import {
    useMarkNotificationsSeen, useNotificationAction, useNotificationCounts, useNotifications, useReadAllNotifications, useUpdateNotification,
} from "@/features/notifications/hooks/use-notifications";
import type { NotificationItem } from "@/features/notifications/interfaces/notifications.interfaces";
import { NotificationRow } from "@/components/notifications/notification-row";
import { NotificationDialog } from "@/components/notifications/notification-dialog";
import { Routes } from "@/routes/routes";

const LATEST = { state: "all", page: 1, limit: 10 } as const;

/**
 * App bar bell (14 §7 bell popover): the badge shows the unread count ("99+" above 99) until notifications are read; clicking
 * opens the latest 10 (unread highlighted), "Mark all read" and a link to the full inbox. Opening the popover marks them seen, not read.
 * Clicking a notification opens it in a modal (NotificationDialog) that steps through this list and marks each one read.
 * The list and badge stay live through the `notifications.changed` realtime event (useNotificationsRealtime in the app shell).
 * @api GET /notifications?state=all&limit=10 · GET /notifications/unread-count · POST /notifications/seen · GET/PATCH /notifications/:id · POST /notifications/read-all
 */
export function NotificationsButton({ active }: { active?: boolean }) {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const list = useNotifications(LATEST, open);
    const counts = useNotificationCounts();
    const seen = useMarkNotificationsSeen();
    const [viewer, setViewer] = useState<{ ids: string[]; index: number | null }>({ ids: [], index: null });
    /** The modal opens once the popover has closed (its focus return would fight the modal's focus trap). */
    const pendingViewer = useRef<{ ids: string[]; index: number } | null>(null);
    const update = useUpdateNotification();
    const act = useNotificationAction();
    const readAll = useReadAllNotifications();

    const onOpenChange = (next: boolean) => {
        setOpen(next);
        if (next && counts.data?.unseen) seen.mutate();
    };
    const go = (to: string) => {
        setOpen(false);
        navigate(to);
    };
    const onOpenRow = (n: NotificationItem) => {
        const ids = (list.data?.data ?? []).map((r) => r.id);
        pendingViewer.current = { ids, index: Math.max(0, ids.indexOf(n.id)) };
        setOpen(false);
    };

    const rows = list.data?.data ?? [];
    const unreadCount = counts.data?.unread ?? 0;
    const label = unreadCount ? `Notifications (${unreadCount} unread)` : "Notifications";

    return (
        <>
            <Popover open={open} onOpenChange={onOpenChange}>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={label} className={cn("relative", (active || open) && "bg-accent text-accent-foreground")}>
                                <Bell />
                                <CountBadge count={unreadCount} ringClassName="ring-[var(--shell-bar)]" />
                            </Button>
                        </PopoverTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">Notifications</TooltipContent>
                </Tooltip>
                <PopoverContent
                    align="end"
                    sideOffset={8}
                    className="flex w-[400px] max-w-[calc(100vw-1rem)] flex-col overflow-hidden p-0"
                    onCloseAutoFocus={(e) => {
                        if (!pendingViewer.current) return;
                        e.preventDefault();
                        setViewer(pendingViewer.current);
                        pendingViewer.current = null;
                    }}
                >
                    <div className="flex items-center gap-1 border-b border-border px-4 py-2.5">
                        <h2 className="flex-1 text-sm font-semibold text-foreground">Notifications</h2>
                        <Button variant="ghost" size="sm" onClick={() => readAll.mutate(undefined)} disabled={!unreadCount}>
                            <CheckCheck /> Mark all read
                        </Button>
                        <Can permission="notifications.preferences.manage_own">
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button variant="ghost" size="icon-sm" aria-label="Notification preferences" onClick={() => go(Routes.notifications.preferences)}>
                                        <Settings />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>Preferences</TooltipContent>
                            </Tooltip>
                        </Can>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto">
                        {list.isLoading ? (
                            <ListSkeleton rows={4} />
                        ) : list.error ? (
                            <ErrorState error={list.error} onRetry={() => list.refetch()} />
                        ) : !rows.length ? (
                            <EmptyState compact icon={Inbox} title="You are all caught up" description="Mentions, assignments, approvals and reminders will appear here." />
                        ) : (
                            rows.map((n) => (
                                <NotificationRow
                                    key={n.id}
                                    n={n}
                                    compact
                                    onOpen={onOpenRow}
                                    onUpdate={(dto) => update.mutate(dto)}
                                    onAction={(row, action) => act.mutate({ id: row.id, action })}
                                    actionPending={act.isPending && act.variables?.id === n.id}
                                />
                            ))
                        )}
                    </div>
                    <div className="flex items-center gap-2 border-t border-border px-4 py-2.5">
                        <span className="flex-1 text-xs text-muted-foreground tabular">{unreadCount ? `${unreadCount} unread` : "No unread notifications"}</span>
                        <Button size="sm" variant="outline" asChild>
                            <Link to={Routes.notifications.root} onClick={() => setOpen(false)}>
                                View all <ArrowRight />
                            </Link>
                        </Button>
                    </div>
                </PopoverContent>
            </Popover>
            <NotificationDialog ids={viewer.ids} index={viewer.index} onIndexChange={(index) => setViewer((v) => ({ ...v, index }))} />
        </>
    );
}
