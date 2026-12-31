import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

interface CollapsibleGroupProps {
    title: ReactNode;
    /** Shown next to the title, e.g. "3/12" or "8 tools". */
    count?: ReactNode;
    /** Extra header content right of the count (badges, hints). Stays outside the toggle. */
    meta?: ReactNode;
    /** Header content left of the toggle (e.g. a select-all checkbox). Stays outside the toggle. */
    leading?: ReactNode;
    /** Header content right of the toggle (e.g. a bulk control for the group's rows). Stays outside the toggle. */
    trailing?: ReactNode;
    /** Uncontrolled initial state. */
    defaultOpen?: boolean;
    /** Controlled state (with `onOpenChange`). */
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    children: ReactNode;
    className?: string;
}

/**
 * A card with a header that collapses its rows: used for long lists grouped by module (permission matrix, MCP tools).
 * Rows go in `children`, usually a `divide-y` list.
 */
export function CollapsibleGroup({ title, count, meta, leading, trailing, defaultOpen, open, onOpenChange, children, className }: CollapsibleGroupProps) {
    return (
        <Collapsible defaultOpen={defaultOpen} open={open} onOpenChange={onOpenChange} className={cn("rounded-lg border border-border bg-card", className)}>
            <div className="flex items-center gap-2 px-3 py-2">
                {leading}
                <CollapsibleTrigger className="group flex min-w-0 flex-1 items-center gap-2 text-left">
                    <span className="truncate text-[13px] font-medium text-foreground">{title}</span>
                    {count !== undefined && <span className="flex-none text-xs text-muted-foreground tabular">{count}</span>}
                    {meta && <span className="hidden min-w-0 items-center gap-1.5 sm:flex">{meta}</span>}
                    <ChevronDown className="ml-auto size-4 flex-none text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                </CollapsibleTrigger>
                {trailing && <div className="flex-none">{trailing}</div>}
            </div>
            <CollapsibleContent>
                <div className="divide-y divide-border-soft border-t border-border">{children}</div>
            </CollapsibleContent>
        </Collapsible>
    );
}
