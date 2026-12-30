import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { TicketPriorityFormOptions, TicketTypeFormOptions } from "@/config/constants/dropdowns/support/support.options";
import { useAcceptAiSuggestion, useCreateWorkItem, useDraftWorkItem } from "@/features/support/hooks/use-support";
import { useWorkflows } from "@/features/tasks/hooks/use-tasks";
import type { AiSuggestion, CreatedWorkItem, TicketType, WorkItemDraft, WorkKind, WorkPriority } from "@/features/support/interfaces/support.interfaces";
import { TicketProjectPicker } from "./support-pickers";
import { workItemPath } from "../support-paths";

const NO_TEAM = "none";

export type WorkItemSource = { type: "message"; messageId: string; kind: WorkKind } | { type: "suggestion"; suggestion: AiSuggestion };

interface Fields {
    title: string;
    description: string;
    priority: WorkPriority;
    ticket_type: TicketType;
    project: { id: string; name: string; code?: string | null } | null;
    team_id: string | null;
}

const fromDraft = (d: WorkItemDraft): Fields => ({ title: d.title, description: d.description, priority: d.priority, ticket_type: d.ticket_type, project: d.project, team_id: d.team?.id ?? null });

function fromSuggestion(s: AiSuggestion): Fields {
    const p = s.payload as Record<string, unknown>;
    return {
        title: String(p.title ?? ""),
        description: String(p.description ?? ""),
        priority: (p.priority as WorkPriority) ?? "NORMAL",
        ticket_type: (p.ticket_type as TicketType) ?? "QUESTION",
        project: null,
        team_id: typeof p.team_id === "string" ? p.team_id : null,
    };
}

/**
 * Create a ticket or a task from a support message (13 §3, §4). From a message the AI drafts title, description and priority
 * from that message and the messages around it; from an AI proposal the proposal is the starting point. Everything is editable.
 * @perm support.ai.use (draft) · support.tickets.create / tasks.tasks.create (create)
 * @api POST /support/ai/conversations/:id/work-items/draft · POST …/work-items · POST /support/ai/suggestions/:id/accept
 */
export function WorkItemDialog({ conversationId, source, open, onOpenChange }: { conversationId: string; source: WorkItemSource | null; open: boolean; onOpenChange: (o: boolean) => void }) {
    const draft = useDraftWorkItem();
    const create = useCreateWorkItem();
    const accept = useAcceptAiSuggestion();
    const kind: WorkKind | null = !source ? null : source.type === "message" ? source.kind : source.suggestion.kind === "TICKET_CREATION" ? "TICKET" : "TASK";
    const workflows = useWorkflows(open && kind === "TASK");
    const [fields, setFields] = useState<Fields | null>(null);
    const [aiNote, setAiNote] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const teams = (workflows.data ?? []).filter((w) => w.team).map((w) => w.team!);

    // Stable identity of what the dialog is about, so a re-render with a new (equal) source object never resets typing.
    const sourceKey = !source ? null : source.type === "message" ? `m:${source.messageId}:${source.kind}` : `s:${source.suggestion.id}`;
    useEffect(() => {
        if (!open || !source) return;
        setError(null);
        setAiNote(null);
        if (source.type === "suggestion") {
            setFields(fromSuggestion(source.suggestion));
            return;
        }
        setFields(null);
        draft.mutate(
            { conversationId, kind: source.kind, message_id: source.messageId },
            {
                onSuccess: (d) => {
                    setFields(fromDraft(d));
                    if (!d.ai.available) setAiNote(`The AI could not draft this (${d.ai.message}). The message is filled in instead; edit it before creating.`);
                },
                onError: (e) => setError(getApiErrorMessage(e)),
            },
        );
        // Draft once per opening.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, sourceKey]);

    const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setFields((f) => (f ? { ...f, [key]: value } : f));
    const busy = create.isPending || accept.isPending;
    const label = kind === "TICKET" ? "ticket" : "task";

    const done = (c: CreatedWorkItem | undefined) => {
        onOpenChange(false);
        if (c) toast({ title: `${c.kind === "TICKET" ? "Ticket" : "Task"} ${c.reference} created`, description: <Link className="text-info underline" to={workItemPath(c)}>Open {c.reference}</Link> });
    };

    const submit = () => {
        if (!fields || !kind || !source || !fields.title.trim()) return;
        setError(null);
        const values = {
            title: fields.title.trim(),
            description: fields.description,
            priority: fields.priority,
            ...(kind === "TICKET" && { ticket_type: fields.ticket_type }),
            // From a message the project starts as the inbox's, so clearing it means "no project"; a proposal without one uses the inbox's.
            ...(source.type === "message" ? { project_id: fields.project?.id ?? null } : fields.project ? { project_id: fields.project.id } : {}),
            ...(kind === "TASK" && { team_id: fields.team_id }),
        };
        if (source.type === "message") {
            create.mutate({ conversationId, kind, message_id: source.messageId, ...values }, { onSuccess: done, onError: (e) => setError(getApiErrorMessage(e)) });
        } else {
            accept.mutate({ id: source.suggestion.id, work: values }, { onSuccess: (r) => done(r.created), onError: (e) => setError(getApiErrorMessage(e)) });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Bot className="size-4 text-violet" /> {source?.type === "suggestion" ? `AI proposes a ${label}` : `Create ${label} with AI`}</DialogTitle>
                    <DialogDescription>
                        {source?.type === "suggestion"
                            ? `Detected in a customer message${source.suggestion.confidence !== null ? ` (${Math.round(source.suggestion.confidence * 100)}% sure)` : ""}. Edit anything, then create it, or close to decide later.`
                            : `Drafted from the message and the messages around it. Edit anything before you create the ${label}.`}
                    </DialogDescription>
                </DialogHeader>

                {!fields && !error && (
                    <div className="space-y-3" role="status" aria-label="Drafting">
                        <p className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> The AI is reading the conversation…</p>
                        <Skeleton className="h-9 w-full" />
                        <Skeleton className="h-32 w-full" />
                        <Skeleton className="h-9 w-1/2" />
                    </div>
                )}
                {aiNote && <div className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-[13px] text-foreground">{aiNote}</div>}
                {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}

                {fields && (
                    <div className="space-y-4">
                        {source?.type === "suggestion" && source.suggestion.explanation && <p className="text-[13px] text-muted-foreground">Why: {source.suggestion.explanation}</p>}
                        <div className="space-y-1.5">
                            <Label htmlFor="work-title">Title</Label>
                            <Input id="work-title" value={fields.title} maxLength={300} onChange={(e) => set("title", e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="work-description">Description</Label>
                            <Textarea id="work-description" rows={8} value={fields.description} onChange={(e) => set("description", e.target.value)} />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Priority</Label>
                                <Select value={fields.priority} onValueChange={(v) => set("priority", v as WorkPriority)}>
                                    <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
                                    <SelectContent>{TicketPriorityFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                            {kind === "TICKET" ? (
                                <div className="space-y-1.5">
                                    <Label>Type</Label>
                                    <Select value={fields.ticket_type} onValueChange={(v) => set("ticket_type", v as TicketType)}>
                                        <SelectTrigger aria-label="Ticket type"><SelectValue /></SelectTrigger>
                                        <SelectContent>{TicketTypeFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                    </Select>
                                </div>
                            ) : (
                                <div className="space-y-1.5">
                                    <Label>Team</Label>
                                    <Select value={fields.team_id ?? NO_TEAM} onValueChange={(v) => set("team_id", v === NO_TEAM ? null : v)}>
                                        <SelectTrigger aria-label="Team"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value={NO_TEAM}>No team</SelectItem>
                                            {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                        <div className="space-y-1.5">
                            <Label>Project</Label>
                            <TicketProjectPicker value={fields.project?.id ?? null} known={fields.project} enabled={open} onChange={(_, picked) => set("project", picked)} />
                            {source?.type === "suggestion" && !fields.project && <p className="text-xs text-muted-foreground">Leave empty to use the inbox's project.</p>}
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button disabled={!fields || !fields.title.trim() || busy} onClick={submit}>
                        {busy && <Loader2 className="animate-spin" />} Create {label}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
