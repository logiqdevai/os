import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { useAcceptAiSuggestion, useCreateWorkItem, useDraftWorkItem } from "@/features/support/hooks/use-support";
import type { AiSuggestion, CreatedWorkItem, TicketType, WorkFields, WorkKind, WorkPriority } from "@/features/support/interfaces/support.interfaces";
import { WorkItemForm, type WorkItemPrefill } from "@/components/support/work-item-form";
import { workItemPath } from "@/routes/work-item-path";

export type WorkItemSource = { type: "message"; messageId: string; kind: WorkKind } | { type: "suggestion"; suggestion: AiSuggestion };

function fromSuggestion(s: AiSuggestion): WorkItemPrefill {
    const p = s.payload as Record<string, unknown>;
    return {
        title: String(p.title ?? ""),
        description: String(p.description ?? ""),
        priority: (p.priority as WorkPriority) ?? "NORMAL",
        ticket_type: (p.ticket_type as TicketType) ?? "QUESTION",
        project: null,
        ...(typeof p.team_id === "string" && { team_id: p.team_id }),
    };
}

/**
 * Create a ticket or a task from a support message (13 §3, §4), with the app's shared task form (Tasks) or ticket form (New
 * ticket). From a message the AI drafts title, description and priority from that message and the messages around it; from an
 * AI proposal the proposal is the starting point. Every field of the form can be set before creating.
 * @perm support.ai.use (draft) · support.tickets.create / tasks.tasks.create (create)
 * @api POST /support/ai/conversations/:id/work-items/draft · POST …/work-items · POST /support/ai/suggestions/:id/accept
 */
export function WorkItemDialog({ conversationId, source, open, onOpenChange }: { conversationId: string; source: WorkItemSource | null; open: boolean; onOpenChange: (o: boolean) => void }) {
    const draft = useDraftWorkItem();
    const create = useCreateWorkItem();
    const accept = useAcceptAiSuggestion();
    const kind: WorkKind | null = !source ? null : source.type === "message" ? source.kind : source.suggestion.kind === "TICKET_CREATION" ? "TICKET" : "TASK";
    const [prefill, setPrefill] = useState<WorkItemPrefill | null>(null);
    const [aiNote, setAiNote] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Stable identity of what the dialog is about, so a re-render with a new (equal) source object never resets typing.
    const sourceKey = !source ? null : source.type === "message" ? `m:${source.messageId}:${source.kind}` : `s:${source.suggestion.id}`;
    useEffect(() => {
        if (!open || !source) return;
        setError(null);
        setAiNote(null);
        if (source.type === "suggestion") {
            setPrefill(fromSuggestion(source.suggestion));
            return;
        }
        setPrefill(null);
        draft.mutate(
            { conversationId, kind: source.kind, message_id: source.messageId },
            {
                onSuccess: (d) => {
                    setPrefill({ title: d.title, description: d.description, priority: d.priority, ticket_type: d.ticket_type, project: d.project, team_id: d.team?.id ?? null });
                    if (!d.ai.available) setAiNote(`The AI could not draft this (${d.ai.message}). The message is filled in instead; edit it before creating.`);
                },
                onError: (e) => setError(getApiErrorMessage(e)),
            },
        );
        // Draft once per opening.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, sourceKey]);

    const label = kind === "TICKET" ? "ticket" : "task";

    const done = (c: CreatedWorkItem | undefined) => {
        onOpenChange(false);
        if (c) toast({ title: `${c.kind === "TICKET" ? "Ticket" : "Task"} ${c.reference} created`, description: <Link className="text-info underline" to={workItemPath(c)}>Open {c.reference}</Link> });
    };

    // Errors are shown by the form (the promise rejects).
    const submit = async (fields: WorkFields) => {
        if (!kind || !source) return;
        if (source.type === "message") done(await create.mutateAsync({ conversationId, kind, message_id: source.messageId, ...fields }));
        else {
            // A proposal carries no project: an empty project field means the inbox's project (the default), not "none".
            const strip = <T extends { project_id?: string | null }>(f: T | undefined) => (f && f.project_id === null ? { ...f, project_id: undefined } : f);
            done((await accept.mutateAsync({ id: source.suggestion.id, work: { task: strip(fields.task), ticket: strip(fields.ticket) } })).created);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Bot className="size-4 text-violet" /> {source?.type === "suggestion" ? `AI proposes a ${label}` : `Create ${label} with AI`}</DialogTitle>
                    <DialogDescription>
                        {source?.type === "suggestion"
                            ? `Detected in a customer message${source.suggestion.confidence !== null ? ` (${Math.round(source.suggestion.confidence * 100)}% sure)` : ""}. Edit anything, then create it, or close to decide later.`
                            : `Drafted from the message and the messages around it. Edit anything before you create the ${label}.`}
                    </DialogDescription>
                </DialogHeader>

                {!prefill && !error && (
                    <div className="space-y-3" role="status" aria-label="Drafting">
                        <p className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> The AI is reading the conversation…</p>
                        <Skeleton className="h-9 w-full" />
                        <Skeleton className="h-32 w-full" />
                        <Skeleton className="h-9 w-1/2" />
                    </div>
                )}
                {aiNote && <div className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-[13px] text-foreground">{aiNote}</div>}
                {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
                {source?.type === "suggestion" && source.suggestion.explanation && <p className="text-[13px] text-muted-foreground">Why: {source.suggestion.explanation}</p>}

                {prefill && kind && source?.type === "suggestion" && <p className="text-xs text-muted-foreground">Leave the project empty to use the inbox&apos;s project.</p>}
                {prefill && kind && <WorkItemForm key={sourceKey ?? ""} kind={kind} prefill={prefill} hideRequester onSubmit={submit} onCancel={() => onOpenChange(false)} />}
            </DialogContent>
        </Dialog>
    );
}
