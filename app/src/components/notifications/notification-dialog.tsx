import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, PartyPopper } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { useNotification, useNotificationCounts } from "@/features/notifications/hooks/use-notifications";
import { NotificationBadges, NotificationDetail, NotificationStateActions, useMarkReadOnView } from "@/components/notifications/notification-detail";
import { Routes } from "@/routes/routes";

interface NotificationDialogProps {
    /** The notifications to step through (the app bar list, in its order). */
    ids: string[];
    /** Position in `ids`; `ids.length` is the end ("caught up") page. Null = closed. */
    index: number | null;
    onIndexChange: (index: number | null) => void;
}

/**
 * App bar notification modal: the same content as /notifications/:id (NotificationDetail), with previous / next arrows
 * (and ← / → keys) through the bell list. Each notification shown is marked read; once nothing is unread it says
 * "You're all caught up".
 * @api GET /notifications/:id · PATCH /notifications/:id · GET /notifications/unread-count
 */
export function NotificationDialog({ ids, index, onIndexChange }: NotificationDialogProps) {
    const open = index !== null;
    const atEnd = index !== null && index >= ids.length;
    const id = index !== null && !atEnd ? ids[index] : undefined;
    const q = useNotification(id);
    const counts = useNotificationCounts(open);
    useMarkReadOnView(q.data);

    const unread = counts.data?.unread ?? 0;
    const caughtUp = counts.isSuccess && unread === 0;
    const canPrev = index !== null && index > 0;
    const canNext = index !== null && index < ids.length;
    const close = () => onIndexChange(null);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (el?.closest("input,textarea,[contenteditable=true]")) return;
            if (e.key === "ArrowLeft" && canPrev) onIndexChange(index! - 1);
            if (e.key === "ArrowRight" && canNext) onIndexChange(index! + 1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, index, canPrev, canNext, onIndexChange]);

    const n = q.data;
    return (
        <Dialog open={open} onOpenChange={(o) => !o && close()}>
            <DialogContent className="max-w-xl" confirmClose={false} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
                <DialogHeader className="pr-8 text-left">
                    <div className="flex items-center gap-1">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button variant="ghost" size="icon-sm" aria-label="Previous notification" disabled={!canPrev} onClick={() => onIndexChange(index! - 1)}><ChevronLeft /></Button>
                            </TooltipTrigger>
                            <TooltipContent>Previous (←)</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button variant="ghost" size="icon-sm" aria-label="Next notification" disabled={!canNext} onClick={() => onIndexChange(index! + 1)}><ChevronRight /></Button>
                            </TooltipTrigger>
                            <TooltipContent>Next (→)</TooltipContent>
                        </Tooltip>
                        <span className="ml-1 text-xs text-muted-foreground tabular">
                            {atEnd ? `${ids.length} of ${ids.length}` : `${(index ?? 0) + 1} of ${ids.length}`}
                            {unread > 0 && ` · ${unread} unread`}
                        </span>
                    </div>
                    <DialogTitle className="pt-2 text-base leading-snug">{atEnd ? "End of the list" : n?.title ?? "Notification"}</DialogTitle>
                    <DialogDescription className="sr-only">Notification details</DialogDescription>
                    {n && !atEnd && <div className="flex flex-wrap gap-1.5 empty:hidden"><NotificationBadges n={n} /></div>}
                </DialogHeader>

                {caughtUp && !atEnd && (
                    <div className="flex items-center gap-2 rounded-md border border-border bg-success-soft px-3 py-2 text-sm text-success">
                        <PartyPopper className="size-4 shrink-0" /> You're all caught up
                    </div>
                )}

                {atEnd ? (
                    caughtUp ? (
                        <EmptyState compact icon={PartyPopper} title="You're all caught up" description="Nothing unread is left. New notifications will appear in the bell." />
                    ) : (
                        <EmptyState
                            compact
                            title="No more notifications here"
                            description={`${unread} unread notification${unread === 1 ? "" : "s"} left in your inbox.`}
                            action={<Button size="sm" asChild><Link to={Routes.notifications.root} onClick={close}>Open inbox</Link></Button>}
                        />
                    )
                ) : q.isLoading ? (
                    <ListSkeleton rows={3} />
                ) : q.error || !n ? (
                    <ErrorState error={q.error} onRetry={() => q.refetch()} />
                ) : (
                    <>
                        <NotificationDetail n={n} onNavigate={close} />
                        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                            <NotificationStateActions n={n} />
                            <Button variant="ghost" size="sm" className="ml-auto" asChild>
                                <Link to={Routes.notifications.notification(n.id)} onClick={close}>Open full page</Link>
                            </Button>
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
