import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Loader2, Lock } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { useCreateMessageWorkItem, useDraftMessageWorkItem, useMessageWorkItems } from "@/features/messaging/hooks/use-messaging";
import type { MessageWorkDraft, MessageWorkItem, MessageWorkKind } from "@/features/messaging/interfaces/messaging.interfaces";
import type { TicketType, WorkFields } from "@/features/support/interfaces/support.interfaces";
import { WorkItemForm, type WorkItemPrefill } from "@/pages/support/components/work-item-form";
import { workItemPath } from "@/pages/support/support-paths";

/** First line of the text as a title (encrypted messages: the browser fills the dialog, nothing goes to the AI). */
function localTitle(text: string) {
    const line = text.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
    const t = line || "Follow up on a message";
    return t.length > 120 ? `${t.slice(0, 117)}…` : t;
}

const fromDraft = (d: MessageWorkDraft, plain: string | null): WorkItemPrefill => {
    const local = d.ai.available === false && d.ai.reason === "encrypted";
    return {
        title: local ? localTitle(plain ?? "") : d.title,
        description: local ? plain ?? "" : d.description,
        priority: d.priority,
        ticket_type: d.ticket_type as TicketType,
        project: d.project,
        team_id: d.team?.id ?? null,
    };
};

/**
 * Create a task or ticket from a chat message (12 §64), with the app's shared task form (Tasks) or ticket form (New ticket).
 * The text AI drafts title, description and priority from the message and the messages around it; every field of the form
 * can be set before creating. End-to-end encrypted messages are never sent to the AI: the form is filled from the text
 * decrypted in this browser, and only what is in the form is stored on the task or ticket.
 * @perm messaging.messages.read + tasks.tasks.create (task) / support.tickets.create (ticket)
 * @api POST /messaging/messages/:id/work-items/draft · POST /messaging/messages/:id/work-items · GET /messaging/messages/:id/work-items
 * @mcp messaging_messages_draft_work_item · messaging_messages_create_work_item · messaging_messages_work_items
 */
export function MessageWorkDialog({ messageId, kind, plainBody, encrypted, open, onOpenChange }: {
    messageId: string;
    kind: MessageWorkKind;
    /** Text of the message as shown here (decrypted for encrypted messages). */
    plainBody: string | null;
    encrypted: boolean;
    open: boolean;
    onOpenChange: (o: boolean) => void;
}) {
    const draft = useDraftMessageWorkItem();
    const create = useCreateMessageWorkItem();
    const existing = useMessageWorkItems(messageId, open);
    const [prefill, setPrefill] = useState<WorkItemPrefill | null>(null);
    const [aiNote, setAiNote] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const label = kind === "TICKET" ? "ticket" : "task";
    const already = (existing.data?.data ?? []).filter((w) => w.kind === kind);

    useEffect(() => {
        if (!open) return;
        setError(null);
        setAiNote(null);
        setPrefill(null);
        draft.mutate(
            { id: messageId, kind },
            {
                onSuccess: (d) => {
                    setPrefill(fromDraft(d, plainBody));
                    if (d.ai.available === false && d.ai.reason !== "encrypted") setAiNote(`The AI could not draft this (${d.ai.message}). The message is filled in instead; edit it before creating.`);
                },
                onError: (e) => setError(getApiErrorMessage(e)),
            },
        );
        // Draft once per opening.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, messageId, kind]);

    const done = (c: MessageWorkItem) => {
        onOpenChange(false);
        toast({ title: `${c.kind === "TICKET" ? "Ticket" : "Task"} ${c.reference} created`, description: <Link className="text-info underline" to={workItemPath(c)}>Open {c.reference}</Link> });
    };

    // Errors are shown by the form (the promise rejects).
    const submit = async (fields: WorkFields) => done(await create.mutateAsync({ id: messageId, kind, ...fields }));

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        {encrypted ? <Lock className="size-4 text-muted-foreground" /> : <Bot className="size-4 text-violet" />} {encrypted ? `Create ${label}` : `Create ${label} with AI`}
                    </DialogTitle>
                    <DialogDescription>
                        {encrypted
                            ? `This message is end-to-end encrypted, so the AI does not read it. The ${label} starts from the message text; only what you keep here is saved on the ${label}.`
                            : `Drafted from the message and the messages around it. Edit anything before you create the ${label}.`}
                    </DialogDescription>
                </DialogHeader>

                {already.length > 0 && (
                    <div className="rounded-md border border-info/40 bg-info-soft px-3 py-2 text-[13px] text-foreground">
                        Already created from this message:{" "}
                        {already.map((w, i) => (
                            <span key={w.id}>{i > 0 && ", "}<Link className="font-medium text-info underline" to={workItemPath(w)}>{w.reference}</Link></span>
                        ))}
                    </div>
                )}
                {!prefill && !error && (
                    <div className="space-y-3" role="status" aria-label="Drafting">
                        <p className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> {encrypted ? "Preparing…" : "The AI is reading the conversation…"}</p>
                        <Skeleton className="h-9 w-full" />
                        <Skeleton className="h-32 w-full" />
                        <Skeleton className="h-9 w-1/2" />
                    </div>
                )}
                {aiNote && <div className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-[13px] text-foreground">{aiNote}</div>}
                {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}

                {prefill && <WorkItemForm key={`${messageId}:${kind}`} kind={kind} prefill={prefill} onSubmit={submit} onCancel={() => onOpenChange(false)} />}
            </DialogContent>
        </Dialog>
    );
}
