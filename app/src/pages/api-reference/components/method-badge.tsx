import { cn } from "@/lib/utils";

/** HTTP method colours from theme tokens: read = success, create = info, change = warning, delete = destructive. */
const TONE: Record<string, string> = {
    GET: "bg-success-soft text-success",
    POST: "bg-info-soft text-info",
    PUT: "bg-warning-soft text-warning",
    PATCH: "bg-warning-soft text-warning",
    DELETE: "bg-destructive/10 text-destructive",
};

/** `GET` / `POST` … pill. `compact` is the sidebar size (DEL instead of DELETE). */
export function MethodBadge({ method, compact, className }: { method: string; compact?: boolean; className?: string }) {
    return (
        <span
            className={cn(
                "inline-flex flex-none items-center justify-center rounded font-mono font-semibold uppercase tracking-wide",
                compact ? "h-[18px] w-[38px] text-[9.5px]" : "h-6 px-2 text-[11px]",
                TONE[method] ?? "bg-secondary text-muted-foreground",
                className,
            )}
        >
            {compact && method === "DELETE" ? "DEL" : method}
        </span>
    );
}
