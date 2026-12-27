import { useState } from "react";
import { AlertTriangle, BookOpen, Check, CheckCheck, ChevronDown, CircleSlash, Loader2, Search, ShieldAlert, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AssistantToolCallPart } from "@/features/assistant/interfaces/assistant.interfaces";

function describe(call: AssistantToolCallPart): { icon: typeof Search; label: string } {
    const i = call.input;
    switch (call.name) {
        case "search_guide":
            return { icon: Search, label: `Searched the Guide for “${String(i.query ?? "")}”` };
        case "read_guide_article":
            return { icon: BookOpen, label: `Read the Guide article “${String(i.slug ?? "")}”` };
        case "find_tools":
            return { icon: Search, label: i.query ? `Looked for actions: “${String(i.query)}”` : "Looked up actions" };
        default:
            return { icon: Wrench, label: call.target_title ?? call.target_tool ?? String(i.name ?? "Action") };
    }
}

/**
 * One tool call of the assistant. Reads show as a compact line; a write waiting for approval shows its arguments and
 * Cancel / Always allow / Approve. "Always allow" approves this call and sets the member's mode for the tool to Always
 * allow; it is hidden for sensitive tools and when the organization policy requires approval (can_always_allow).
 * Writes the member already set to Always allow run at once and show "Allowed automatically".
 */
export function AssistantToolCard({ call, onDecide, disabled }: { call: AssistantToolCallPart; onDecide: (decision: "approve" | "reject", alwaysAllow?: boolean) => void; disabled?: boolean }) {
    const [open, setOpen] = useState(call.status === "awaiting_approval");
    const { icon: Icon, label } = describe(call);
    const waiting = call.status === "awaiting_approval";
    const args = call.name === "run_tool" ? (call.input.arguments as Record<string, unknown> | undefined) ?? {} : call.input;
    const StatusIcon = call.status === "running" || call.status === "pending" ? Loader2 : call.status === "failed" ? AlertTriangle : call.status === "rejected" ? CircleSlash : waiting ? ShieldAlert : Check;

    return (
        <div className={cn("rounded-lg border text-[12.5px]", waiting ? "border-warning/50 bg-warning-soft/40" : "border-border bg-card")}>
            <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left">
                <Icon className="size-3.5 flex-none text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-foreground">{label}</span>
                {call.sensitive && <Badge variant="warning" className="flex-none">Sensitive</Badge>}
                {call.auto_approved && <Badge variant="info" className="flex-none" title="You set this action to Always allow in your Tool permissions">Allowed automatically</Badge>}
                <StatusIcon className={cn("size-3.5 flex-none", (call.status === "running" || call.status === "pending") && "animate-spin text-muted-foreground", call.status === "done" && "text-success", call.status === "failed" && "text-danger", call.status === "rejected" && "text-muted-foreground", waiting && "text-warning")} />
                <ChevronDown className={cn("size-3.5 flex-none text-muted-foreground transition-transform", open && "rotate-180")} />
            </button>
            {open && (
                <div className="space-y-2 border-t border-border px-2.5 py-2">
                    {call.target_tool && <p className="font-mono text-[11px] text-muted-foreground">{call.target_tool}</p>}
                    {Object.keys(args).length > 0 && (
                        <pre className="max-h-48 overflow-auto rounded-md bg-secondary p-2 font-mono text-[11px] leading-relaxed text-foreground">{JSON.stringify(args, null, 2)}</pre>
                    )}
                    {call.result && !waiting && (
                        <details>
                            <summary className={cn("cursor-pointer select-none", call.is_error ? "text-danger" : "text-muted-foreground")}>{call.status === "rejected" ? "Cancelled" : call.is_error ? "Error" : "Result"}</summary>
                            <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-secondary p-2 font-mono text-[11px]">{call.result}</pre>
                        </details>
                    )}
                </div>
            )}
            {waiting && (
                <div className="flex flex-wrap items-center gap-2 border-t border-warning/40 px-2.5 py-2">
                    <span className="min-w-[8rem] flex-1 text-[12px] text-foreground">{call.sensitive ? "This is a sensitive action. Check it before you approve." : "This will change data. Approve?"}</span>
                    <Button size="sm" variant="outline" disabled={disabled} onClick={() => onDecide("reject")}><X /> Cancel</Button>
                    {call.can_always_allow && !call.sensitive && (
                        <Button size="sm" variant="outline" disabled={disabled} onClick={() => onDecide("approve", true)} title="Approve, and run this action without asking from now on"><CheckCheck /> Always allow</Button>
                    )}
                    <Button size="sm" disabled={disabled} onClick={() => onDecide("approve")}><Check /> Approve</Button>
                </div>
            )}
        </div>
    );
}
