import { AlertOctagon, Bug, Circle, CircleCheck, CircleDashed, CircleDot, CircleSlash, Eye, Minus, Repeat, SignalHigh, SignalLow, SignalMedium, Sparkles, SquareCheck, Tag, TrendingUp, Wrench, type LucideIcon } from "lucide-react";
import { ColorDot } from "@/components/ui/color-picker";
import { cssColor } from "@/lib/color";
import type { BadgeVariant } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { TaskPriorityFormOptions } from "@/config/constants/dropdowns/tasks/task-form.options";
import type { DeploymentStatus, ReleaseStatus, TaskPriority, TaskStatusCategory } from "@/features/tasks/interfaces/tasks.interfaces";
import { cn } from "@/lib/utils";

const categoryIcon = { BACKLOG: CircleDashed, TODO: Circle, IN_PROGRESS: CircleDot, IN_REVIEW: Eye, BLOCKED: AlertOctagon, DONE: CircleCheck, CANCELLED: CircleSlash } as const;
const categoryTone: Record<TaskStatusCategory, string> = {
    BACKLOG: "text-ash", TODO: "text-muted-foreground", IN_PROGRESS: "text-warning", IN_REVIEW: "text-violet", BLOCKED: "text-danger", DONE: "text-success", CANCELLED: "text-ash",
};

/** Linear-style status glyph: shape from the category, tone from the status color. */
export function StatusIcon({ category, color, className }: { category: TaskStatusCategory | null | undefined; color?: string | null; className?: string }) {
    const Icon = categoryIcon[category ?? "TODO"];
    const custom = color && color !== "neutral" ? cssColor(color) : undefined;
    return <Icon aria-hidden className={cn("size-4 shrink-0", !custom && categoryTone[category ?? "TODO"], className)} style={custom ? { color: custom } : undefined} />;
}

const priorityIcon = { NONE: Minus, LOW: SignalLow, MEDIUM: SignalMedium, HIGH: SignalHigh, URGENT: AlertOctagon } as const;
const priorityTone: Record<TaskPriority, string> = { NONE: "text-ash", LOW: "text-muted-foreground", MEDIUM: "text-muted-foreground", HIGH: "text-foreground", URGENT: "text-danger" };

export function PriorityIcon({ priority, className }: { priority: TaskPriority; className?: string }) {
    const Icon = priorityIcon[priority];
    const label = getDropdownOptionLabel(TaskPriorityFormOptions, priority);
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span className="inline-flex" aria-label={label}><Icon className={cn("size-4 shrink-0", priorityTone[priority], className)} /></span>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}

export function PriorityGlyph({ priority }: { priority: TaskPriority }) {
    const Icon = priorityIcon[priority];
    return <Icon aria-hidden className={cn("size-4 shrink-0", priorityTone[priority])} />;
}

/** Icons of the default task types (TaskType.icon, kebab-case lucide names); other types get a tag. */
const typeIcons: Record<string, LucideIcon> = { "square-check": SquareCheck, bug: Bug, sparkles: Sparkles, "trending-up": TrendingUp, wrench: Wrench };

/** Task type glyph: icon from TaskType.icon, tone from TaskType.color (theme token or hex). */
export function TaskTypeIcon({ type, className }: { type: { icon: string | null; color: string | null } | null | undefined; className?: string }) {
    if (!type) return null;
    const Icon = (type.icon && typeIcons[type.icon]) || Tag;
    const custom = type.color ? cssColor(type.color) : undefined;
    return <Icon aria-hidden className={cn("size-4 shrink-0", !custom && "text-muted-foreground", className)} style={custom ? { color: custom } : undefined} />;
}

/**
 * Repeat marker for list rows and board cards (06 §3 recurring tasks): the original that holds a running repeat rule
 * (`has_recurrence`, info tone like the Repeat property) or a copy a rule made (`recurring_template_task_id`, muted). Nothing for other tasks.
 * @data Task.has_recurrence (ScheduledJob tasks.recurrence.<id>, ACTIVE or PAUSED) · Task.recurring_template_task_id
 */
export function TaskRepeatMarker({ task, className }: { task: { has_recurrence?: boolean; recurring_template_task_id: string | null }; className?: string }) {
    const label = task.has_recurrence ? "Repeating task" : task.recurring_template_task_id ? "Copy of a repeating task" : null;
    if (!label) return null;
    return (
        <span className={cn("inline-flex", task.has_recurrence ? "text-info" : "text-muted-foreground", className)} title={label}>
            <Repeat className="size-3.5" aria-hidden />
            <span className="sr-only">{label}</span>
        </span>
    );
}

/** Small colored dot for labels. */
export function LabelDot({ color }: { color: string | null | undefined }) {
    return <ColorDot color={color} />;
}

export function LabelChip({ label }: { label: { name: string; color: string | null } }) {
    return (
        <span className="inline-flex h-5 items-center gap-1 rounded-full border border-border px-1.5 text-[11px] text-muted-foreground">
            <LabelDot color={label.color} />
            {label.name}
        </span>
    );
}


/** Badge tones for releases and deployments. */
export const releaseVariant: Record<ReleaseStatus, BadgeVariant> = { PLANNED: "neutral", IN_PROGRESS: "info", RELEASED: "success", CANCELLED: "neutral" };
export const deploymentVariant: Record<DeploymentStatus, BadgeVariant> = { PENDING: "neutral", IN_PROGRESS: "info", SUCCEEDED: "success", FAILED: "danger", ROLLED_BACK: "warning" };
