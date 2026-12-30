import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Loader2, Lock } from "lucide-react";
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
import { useCreateMessageWorkItem, useDraftMessageWorkItem, useMessageWorkItems } from "@/features/messaging/hooks/use-messaging";
import { useWorkflows } from "@/features/tasks/hooks/use-tasks";
import type { MessageWorkDraft, MessageWorkItem, MessageWorkKind, MessageWorkPriority } from "@/features/messaging/interfaces/messaging.interfaces";
import { TicketProjectPicker } from "@/pages/support/components/support-pickers";
import { workItemPath } from "@/pages/support/support-paths";

const NO_TEAM = "none";

interface Fields {
    title: string;
    description: string;
    priority: MessageWorkPriority;
    ticket_type: string;
    project: { id: string; name: string; code?: string | null } | null;
    team_id: string | null;
}

/** First line of the text as a title (encrypted messages: the browser fills the dialog, nothing goes to the AI). */
function localTitle(text: string) {
    const line = text.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
    const t = line || "Follow up on a message";
    return t.length > 120 ? `${t.slice(0, 117)}…` : t;
}

const fromDraft = (d: MessageWorkDraft, plain: string | null): Fields => {
    const local = d.ai.available === false && d.ai.reason === "encrypted";
    return {
        title: local ? localTitle(plain ?? "") : d.title,
        description: local ? plain ?? "" : d.description,
        priority: d.priority,
        ticket_type: d.ticket_type,
        project: d.project,
        team_id: d.team?.id ?? null,
    };
};

/**
 * Create a task or ticket from a chat message (12 §64). The text AI drafts title, description and priority from the message
 * and the messages around it; everything is editable. End-to-end encrypted messages are never sent to the AI: the dialog is
 * filled from the text decrypted in this browser, and only what is in the dialog is stored on the task or ticket.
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
    const workflows = useWorkflows(open && kind === "TASK");
    const [fields, setFields] = useState<Fields | null>(null);
    const [aiNote, setAiNote] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const teams = (workflows.data ?? []).filter((w) => w.team).map((w) => w.team!);
    const label = kind === "TICKET" ? "ticket" : "task";
    const already = (existing.data?.data ?? []).filter((w) => w.kind === kind);

    useEffect(() => {
        if (!open) return;
        setError(null);
        setAiNote(null);
        setFields(null);
        draft.mutate(
            { id: messageId, kind },
            {
                onSuccess: (d) => {
                    setFields(fromDraft(d, plainBody));
                    if (d.ai.available === false && d.ai.reason !== "encrypted") setAiNote(`The AI could not draft this (${d.ai.message}). The message is filled in instead; edit it before creating.`);
                },
                onError: (e) => setError(getApiErrorMessage(e)),
            },
        );
        // Draft once per opening.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, messageId, kind]);

    const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setFields((f) => (f ? { ...f, [key]: value } : f));

    const done = (c: MessageWorkItem) => {
        onOpenChange(false);
        toast({ title: `${c.kind === "TICKET" ? "Ticket" : "Task"} ${c.reference} created`, description: <Link className="text-info underline" to={workItemPath(c)}>Open {c.reference}</Link> });
    };

    const submit = () => {
        if (!fields || !fields.title.trim()) return;
        setError(null);
        create.mutate(
            {
                id: messageId,
                kind,
                title: fields.title.trim(),
                description: fields.description,
                priority: fields.priority,
                ...(kind === "TICKET" && { ticket_type: fields.ticket_type }),
                project_id: fields.project?.id ?? null,
                team_id: fields.team_id,
            },
            { onSuccess: done, onError: (e) => setError(getApiErrorMessage(e)) },
        );
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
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
                {!fields && !error && (
                    <div className="space-y-3" role="status" aria-label="Drafting">
                        <p className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> {encrypted ? "Preparing…" : "The AI is reading the conversation…"}</p>
                        <Skeleton className="h-9 w-full" />
                        <Skeleton className="h-32 w-full" />
                        <Skeleton className="h-9 w-1/2" />
                    </div>
                )}
                {aiNote && <div className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-[13px] text-foreground">{aiNote}</div>}
                {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}

                {fields && (
                    <div className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="msg-work-title">Title</Label>
                            <Input id="msg-work-title" value={fields.title} maxLength={300} onChange={(e) => set("title", e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="msg-work-description">Description</Label>
                            <Textarea id="msg-work-description" rows={8} value={fields.description} onChange={(e) => set("description", e.target.value)} />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Priority</Label>
                                <Select value={fields.priority} onValueChange={(v) => set("priority", v as MessageWorkPriority)}>
                                    <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
                                    <SelectContent>{TicketPriorityFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                            {kind === "TICKET" ? (
                                <div className="space-y-1.5">
                                    <Label>Type</Label>
                                    <Select value={fields.ticket_type} onValueChange={(v) => set("ticket_type", v)}>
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
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button disabled={!fields || !fields.title.trim() || create.isPending} onClick={submit}>
                        {create.isPending && <Loader2 className="animate-spin" />} Create {label}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
