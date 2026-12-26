import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { CircleAlert, Inbox, Lock, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getApiErrorMessage, getApiErrorStatus } from "@/lib/api-error";

interface StateProps {
    icon?: LucideIcon;
    title: string;
    description?: ReactNode;
    action?: ReactNode;
    className?: string;
    compact?: boolean;
    /** Draw the card frame around the state. Use when the state stands on the page by itself (not inside a card, table or panel). */
    card?: boolean;
}

/**
 * The one empty / info state of the app (never a blank screen, never plain "No X yet" text).
 * Inside a card, table or panel use it as is (`compact` in small panels); standing on the page by itself pass `card`.
 * `action`: only a real create/add action of that list on this page, shown only when the user has its permission.
 */
export function EmptyState({ icon: Icon = Inbox, title, description, action, className, compact, card }: StateProps) {
    // A card state uses the same size as the empty state of a DataTable, so every list looks the same when empty.
    const tight = compact || card;
    return (
        <div data-slot="empty-state" className={cn("flex flex-col items-center justify-center text-center", tight ? "gap-2 px-4 py-8" : "gap-3 px-6 py-16", card && "rounded-2xl border border-border-soft bg-card", className)}>
            <div className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Icon className="size-5" />
            </div>
            <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">{title}</p>
                {description && <p className="mx-auto max-w-sm text-[13px] text-muted-foreground">{description}</p>}
            </div>
            {action}
        </div>
    );
}

/** 403 state (roles-and-permissions rule §4): clear message, not a crash or blank page. */
export function NoAccessState({ description, card }: { description?: string; card?: boolean }) {
    return (
        <EmptyState
            card={card}
            icon={Lock}
            title="You don't have access to this"
            description={description ?? "Ask an administrator of your organization for the permission you need."}
        />
    );
}

/** Error state from any API error: 403 → no access, 404 → not found, else retry. */
export function ErrorState({ error, onRetry, className, card }: { error: unknown; onRetry?: () => void; className?: string; card?: boolean }) {
    const status = getApiErrorStatus(error);
    if (status === 403) return <NoAccessState card={card} />;
    if (status === 404) return <EmptyState card={card} icon={SearchX} title="Not found" description="It may have been deleted, or you may not have access to it." className={className} />;
    return (
        <EmptyState
            card={card}
            icon={CircleAlert}
            title="Couldn't load this"
            description={getApiErrorMessage(error)}
            className={className}
            action={onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
        />
    );
}

/** Skeleton rows for tables and lists. */
export function ListSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
    return (
        <div className={cn("space-y-2 p-4", className)}>
            {Array.from({ length: rows }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
            ))}
        </div>
    );
}

export function PageSkeleton() {
    return (
        <div className="space-y-4 p-6">
            <Skeleton className="h-7 w-56" />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-20" />
                ))}
            </div>
            <Skeleton className="h-64 w-full" />
        </div>
    );
}
