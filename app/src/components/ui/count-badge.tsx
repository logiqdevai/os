import { cn } from "@/lib/utils";

/** Shows a count as "99+" above 99. */
const formatBadgeCount = (count: number) => (count > 99 ? "99+" : String(count));

/**
 * Red unread-count pill pinned to the top-right corner of an icon (the bell in the app bar, apps in the rail). The parent
 * must be `relative`. `ringClassName` matches the ring to the surface behind the icon so the pill reads as cut out of it.
 * Hidden from screen readers: put the count in the control's accessible name instead.
 */
export function CountBadge({ count, className, ringClassName = "ring-background" }: { count: number; className?: string; ringClassName?: string }) {
    if (count <= 0) return null;
    return (
        <span
            aria-hidden
            className={cn(
                "pointer-events-none absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none tabular-nums text-white shadow-sm ring-2",
                ringClassName,
                className
            )}
        >
            {formatBadgeCount(count)}
        </span>
    );
}
