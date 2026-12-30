import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import {
    AlertTriangle, Bell, Bot, Boxes, CheckCircle2, CircleSlash, Clock, Combine, Filter, GitBranch, GitFork, Hourglass, ListChecks, MessageSquare, Repeat, Send, Sigma, Sparkles,
    SquareFunction, UserCheck, Webhook, Workflow, Zap, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { GraphNode, StepStatus } from "@/features/automation/interfaces/automation.interfaces";
import { portLabel } from "../graph-model";

export interface BlockNodeData extends Record<string, unknown> {
    node: GraphNode;
    title: string;
    subtitle: string;
    category: string;
    ports: string[];
    destructive: boolean;
    problem: string | null;
    /** Run view: status of the node's (last) step and how many times it ran. */
    status?: StepStatus | null;
    runs?: number;
    /** Builder: last "Test step" result. */
    tested?: "ok" | "error" | null;
}

export type BlockFlowNode = Node<BlockNodeData, "block">;

const ICONS: Record<string, LucideIcon> = {
    trigger: Zap, "logic.if": GitBranch, "logic.switch": GitFork, "logic.loop": Repeat, "logic.merge": Combine, "logic.filter": Filter, "logic.aggregate": Sigma,
    "data.set": SquareFunction, "logic.stop": CircleSlash, "flow.wait": Clock, "flow.wait_event": Hourglass, "flow.approval": UserCheck, "flow.run_workflow": Workflow,
    "human.task": ListChecks, "ai.step": Sparkles, "ai.agent": Bot, "notifications.notify": Bell, "comm.send": Send, "messaging.message.post": MessageSquare, "webhook.call": Webhook,
};

/** Token-based accent per category (works in light and dark). */
const ACCENT: Record<string, string> = {
    trigger: "bg-primary text-primary-foreground",
    logic: "bg-violet-soft text-violet",
    flow: "bg-warning-soft text-warning",
    data: "bg-info-soft text-info",
    ai: "bg-violet-soft text-violet",
    people: "bg-success-soft text-success",
    communication: "bg-info-soft text-info",
    module: "bg-secondary text-foreground",
};

const STATUS_RING: Partial<Record<StepStatus, string>> = {
    SUCCEEDED: "ring-2 ring-success",
    FAILED: "ring-2 ring-danger",
    RUNNING: "ring-2 ring-info",
    WAITING: "ring-2 ring-warning",
    AWAITING_APPROVAL: "ring-2 ring-warning",
    SKIPPED: "opacity-60",
    CANCELLED: "opacity-60",
};

export const iconFor = (type: string): LucideIcon => ICONS[type] ?? Boxes;

function BlockNodeImpl({ data, selected }: NodeProps<BlockFlowNode>) {
    const { node, title, subtitle, category, ports, destructive, problem, status, runs, tested } = data;
    const Icon = iconFor(node.type);
    const isTrigger = node.type === "trigger";
    const labelled = ports.length > 1 || (ports[0] && ports[0] !== "out");
    return (
        <div
            className={cn(
                "w-[220px] rounded-lg border bg-card text-card-foreground shadow-sm transition-shadow",
                selected ? "border-primary shadow-md" : "border-border",
                node.disabled && "opacity-50",
                status ? STATUS_RING[status] : null,
            )}
        >
            {!isTrigger && <Handle type="target" position={Position.Left} className="!size-3 !border-2 !border-card !bg-border-strong" />}
            <div className="flex items-start gap-2 p-2.5">
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-md", ACCENT[category] ?? ACCENT.module)}><Icon className="size-4" /></span>
                <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium leading-tight">{title}</div>
                    <div className="truncate text-xs text-muted-foreground">{subtitle}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                    {problem && <span title={problem}><AlertTriangle className="size-3.5 text-warning" aria-label={problem} /></span>}
                    {destructive && !problem && <span title="Destructive or customer-facing"><AlertTriangle className="size-3.5 text-danger" aria-label="Destructive or customer-facing" /></span>}
                    {tested === "ok" && <CheckCircle2 className="size-3.5 text-success" aria-label="Tested" />}
                    {tested === "error" && <AlertTriangle className="size-3.5 text-danger" aria-label="Test failed" />}
                    {runs !== undefined && runs > 1 && <span className="rounded bg-secondary px-1 text-[10px] tabular text-muted-foreground">×{runs}</span>}
                </div>
            </div>
            {labelled ? (
                <div className="space-y-0.5 border-t border-border-soft py-1.5">
                    {ports.map((p) => (
                        <div key={p} className="relative flex h-5 items-center justify-end pr-3 text-[11px] text-muted-foreground">
                            <span className={cn(p === "error" && "text-danger")}>{portLabel(p, node) || "Next"}</span>
                            <Handle id={p} type="source" position={Position.Right} className={cn("!size-3 !border-2 !border-card", p === "error" ? "!bg-danger" : "!bg-primary")} style={{ top: "50%" }} />
                        </div>
                    ))}
                </div>
            ) : ports.length === 1 ? (
                <Handle id="out" type="source" position={Position.Right} className="!size-3 !border-2 !border-card !bg-primary" />
            ) : null}
        </div>
    );
}

export const BlockNode = memo(BlockNodeImpl);
export const nodeTypes = { block: BlockNode };
