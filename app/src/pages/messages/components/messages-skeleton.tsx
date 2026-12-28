import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Loading placeholders shaped like the Messages layout (channel sidebar | conversation header, tabs, messages, composer).
 * Kept free of messaging imports: it is also the route fallback while the Messages code loads.
 */

const MESSAGE_ROWS = [
    { lines: ["w-3/5"], name: "w-28" },
    { lines: ["w-4/5", "w-2/5"], name: "w-36" },
    { lines: ["w-1/2"], name: "w-24" },
    { lines: ["w-3/4", "w-3/5"], name: "w-32" },
    { lines: ["w-2/5"], name: "w-28" },
];

/** Message rows as MessageItem lays them out (avatar, name + time, text), newest at the bottom. */
export function MessageRowsSkeleton({ className }: { className?: string }) {
    return (
        <div className={cn("flex min-h-0 flex-1 flex-col justify-end overflow-hidden pb-2", className)} aria-busy="true" aria-label="Loading messages">
            {MESSAGE_ROWS.map((row, i) => (
                <div key={i} className="flex gap-2.5 px-5 pb-px pt-2">
                    <Skeleton className="size-9 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                        <div className="flex items-center gap-2">
                            <Skeleton className={cn("h-3.5", row.name)} />
                            <Skeleton className="h-3 w-10" />
                        </div>
                        {row.lines.map((w, j) => <Skeleton key={j} className={cn("h-3.5", w)} />)}
                    </div>
                </div>
            ))}
        </div>
    );
}

/** The message box: field and toolbar with the send button. */
function ComposerSkeleton() {
    return (
        <div className="shrink-0 px-2 pb-2 md:px-4 md:pb-4">
            <div className="rounded-xl border border-border-strong bg-card p-1.5 shadow-xs">
                <div className="px-2 py-2.5"><Skeleton className="h-4 w-48" /></div>
                <div className="flex items-center gap-1.5 px-1 pt-0.5">
                    {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="size-6 rounded-md" />)}
                    <Skeleton className="ml-auto h-8 w-[72px] rounded-md" />
                </div>
            </div>
        </div>
    );
}

/** A whole conversation: header, Messages / Files / Pins tabs, message rows and the message box. */
export function ConversationSkeleton() {
    return (
        <div className="flex h-full min-w-0 flex-1 flex-col" aria-busy="true">
            <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-2 md:px-4">
                <Skeleton className="size-5 shrink-0 rounded-[5px]" />
                <Skeleton className="h-5 w-40" />
                <div className="ml-auto flex items-center gap-2">
                    <Skeleton className="size-7 rounded-md" />
                    <Skeleton className="size-7 rounded-md" />
                    <Skeleton className="h-7 w-12 rounded-md" />
                    <Skeleton className="size-7 rounded-md" />
                </div>
            </div>
            <div className="flex h-9 shrink-0 items-center gap-4 border-b border-border px-2 md:px-4">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3.5 w-12" />
                <Skeleton className="h-3.5 w-12" />
            </div>
            <MessageRowsSkeleton />
            <ComposerSkeleton />
        </div>
    );
}

/** The channel list: header, shortcut links, then the channel and direct message groups. */
export function ChannelSidebarSkeleton({ className }: { className?: string }) {
    const group = (rows: number) => (
        <div className="space-y-0.5">
            <div className="flex h-7 items-center px-2"><Skeleton className="h-3 w-20" /></div>
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="flex h-8 items-center gap-2 px-2">
                    <Skeleton className="size-4 shrink-0 rounded-[4px]" />
                    <Skeleton className={cn("h-3.5", ["w-24", "w-32", "w-20", "w-28"][i % 4])} />
                </div>
            ))}
        </div>
    );
    return (
        <aside className={cn("flex min-h-0 flex-col border-r border-border bg-card", className)} aria-busy="true">
            <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="size-7 rounded-full" />
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-hidden p-2">
                <div className="space-y-0.5">
                    {["w-16", "w-20", "w-14", "w-20", "w-14", "w-28"].map((w, i) => (
                        <div key={i} className="flex h-8 items-center gap-2 px-2">
                            <Skeleton className="size-4 shrink-0 rounded-[4px]" />
                            <Skeleton className={cn("h-3.5", w)} />
                        </div>
                    ))}
                </div>
                {group(3)}
                {group(4)}
            </div>
        </aside>
    );
}

/** Route fallback while the Messages code loads: same columns as the Messages layout. */
export default function MessagesSkeleton() {
    return (
        <div className="flex h-full min-h-0 w-full">
            <ChannelSidebarSkeleton className="hidden w-64 shrink-0 md:flex" />
            <div className="flex min-h-0 min-w-0 flex-1"><ConversationSkeleton /></div>
        </div>
    );
}
