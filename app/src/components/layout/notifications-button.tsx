import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Bell, CheckCheck, Inbox, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Can } from "@/components/access/can";
import { cn } from "@/lib/utils";
import {
    useMarkNotificationsSeen, useNotificationAction, useNotificationCounts, useNotifications, useOpenNotification, useReadAllNotifications, useUpdateNotification,
} from "@/features/notifications/hooks/use-notifications";
import type { NotificationItem } from "@/features/notifications/interfaces/notifications.interfaces";
import { NotificationRow } from "@/pages/notifications/components/notification-row";

const LATEST = { state: "all", page: 1, limit: 10 } as const;

/**
 * App bar bell (14 §7 bell popover): the badge shows the unread count ("99+" above 99) until notifications are read; clicking
 * opens the latest 10 (unread highlighted), "Mark all read" and a link to the full inbox. Opening the popover marks them seen, not read.
 * The list and badge stay live through the `notifications.changed` realtime event (useNotificationsRealtime in the app shell).
 * @api GET /notifications?state=all&limit=10 · GET /notifications/unread-count · POST /notifications/seen · POST /notifications/:id/open · POST /notifications/read-all
 */
export function NotificationsButton({ active }: { active?: boolean }) {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const list = useNotifications(LATEST, open);
    const counts = useNotificationCounts();
    const seen = useMarkNotificationsSeen();
    const openNotification = useOpenNotification();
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
    const onOpenRow = (n: NotificationItem) =>
        openNotification.mutate(n.id, { onSuccess: (res) => go(res.action_url && res.action_url.startsWith("/") ? res.action_url : `/notifications/${n.id}`) });

    const rows = list.data?.data ?? [];
    const unreadCount = counts.data?.unread ?? 0;
    const label = unreadCount ? `Notifications (${unreadCount} unread)` : "Notifications";

    return (
        <Popover open={open} onOpenChange={onOpenChange}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={label} className={cn("relative", (active || open) && "bg-accent text-accent-foreground")}>
                            <Bell />
                            {unreadCount > 0 && (
                                <span aria-hidden className="pointer-events-none absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none tabular-nums text-white shadow-sm ring-2 ring-[var(--shell-bar)]">
                                    {unreadCount > 99 ? "99+" : unreadCount}
                                </span>
                            )}
                        </Button>
                    </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">Notifications</TooltipContent>
            </Tooltip>
            <PopoverContent align="end" sideOffset={8} className="flex w-[400px] max-w-[calc(100vw-1rem)] flex-col overflow-hidden p-0">
                <div className="flex items-center gap-1 border-b border-border px-4 py-2.5">
                    <h2 className="flex-1 text-sm font-semibold text-foreground">Notifications</h2>
                    <Button variant="ghost" size="sm" onClick={() => readAll.mutate(undefined)} disabled={!unreadCount}>
                        <CheckCheck /> Mark all read
                    </Button>
                    <Can permission="notifications.preferences.manage_own">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button variant="ghost" size="icon-sm" aria-label="Notification preferences" onClick={() => go("/notifications/preferences")}>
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
                        <Link to="/notifications" onClick={() => setOpen(false)}>
                            View all <ArrowRight />
                        </Link>
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    );
}
