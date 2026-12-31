import type { LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface ToolModeChoice<V extends string> {
    id: V;
    label: string;
    icon: LucideIcon;
    /** Why the choice cannot be picked (shown in its tooltip); omit when it can. */
    disabledReason?: string;
}

/**
 * Icon segmented control for one MCP tool's mode (allow · ask · block), like Claude's connector tool settings: one
 * button per choice with a tooltip, the current one raised. Used by every tool permission list (member and policy).
 * Also the bulk control of a list or group (value null when its tools differ).
 * Keyboard: a radiogroup of buttons; Tab moves through them, Enter/Space picks.
 */
export function ToolModeToggle<V extends string>({ value, choices, onChange, disabled, label, className }: {
    /** null = mixed (a bulk control over tools with different modes): no choice raised. */
    value: V | null;
    choices: ToolModeChoice<V>[];
    onChange: (v: V) => void;
    disabled?: boolean;
    /** Accessible name, e.g. "Permission for Create task". */
    label: string;
    className?: string;
}) {
    return (
        <div role="radiogroup" aria-label={label} className={cn("inline-flex items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5", disabled && "opacity-60", className)}>
            {choices.map((c) => {
                const active = c.id === value;
                const off = disabled || !!c.disabledReason;
                const Icon = c.icon;
                return (
                    <Tooltip key={c.id}>
                        <TooltipTrigger asChild>
                            {/* span keeps the tooltip working on a disabled button */}
                            <span className="inline-flex">
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    aria-label={c.label}
                                    disabled={off}
                                    onClick={() => !active && onChange(c.id)}
                                    className={cn(
                                        "inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors",
                                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                        active ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "hover:bg-background/60 hover:text-foreground",
                                        off && !active && "cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted-foreground",
                                        off && active && "cursor-default",
                                    )}
                                >
                                    <Icon className="size-4" />
                                </button>
                            </span>
                        </TooltipTrigger>
                        <TooltipContent side="top">{c.disabledReason ? `${c.label} — ${c.disabledReason}` : c.label}</TooltipContent>
                    </Tooltip>
                );
            })}
        </div>
    );
}
