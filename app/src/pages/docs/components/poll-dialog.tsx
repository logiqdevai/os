import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreatePoll, useUpdatePoll } from "@/features/docs/hooks/use-docs";
import type { PollInput, WikiPoll, WikiPollResultsVisibility } from "@/features/docs/interfaces/docs.interfaces";
import { WikiPollResultsVisibilityOptions } from "@/config/constants/dropdowns/docs/docs.options";

const MAX_OPTIONS = 20;
type DraftOption = { key: string; id?: string; label: string; votes?: number };
let seq = 0;
const blank = (): DraftOption => ({ key: `o${++seq}`, label: "" });
/** `yyyy-MM-ddTHH:mm` in local time for <input type="datetime-local">. */
const toLocalInput = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const errorMessage = (e: unknown) => {
    const m = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
    return Array.isArray(m) ? m.join(". ") : m || "Could not save the poll.";
};

/**
 * Create or edit a poll (15 §5b). Opened from Docs → Polls, and by the chat composer (which passes `channelId` and
 * shares the created poll into the message).
 * @perm create docs.polls.create · edit owner or docs.polls.update
 * @api POST /docs/polls · PATCH /docs/polls/:id
 * @ui after the first vote the choice mode and the anonymous setting are locked; options with votes can't be removed (API says so)
 */
export function PollDialog({ open, onOpenChange, poll, channelId, note, onSaved }: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    /** Edit this poll; omit to create one. */
    poll?: WikiPoll;
    channelId?: string;
    /** Extra line under the description (e.g. that the poll itself is not end-to-end encrypted). */
    note?: string;
    onSaved?: (poll: WikiPoll) => void;
}) {
    const create = useCreatePoll();
    const update = useUpdatePoll();
    const saving = create.isPending || update.isPending;
    const [question, setQuestion] = useState("");
    const [description, setDescription] = useState("");
    const [options, setOptions] = useState<DraftOption[]>([blank(), blank()]);
    const [multiple, setMultiple] = useState(false);
    const [maxChoices, setMaxChoices] = useState("");
    const [anonymous, setAnonymous] = useState(false);
    const [visibility, setVisibility] = useState<WikiPollResultsVisibility>("ALWAYS");
    const [changeable, setChangeable] = useState(true);
    const [closesAt, setClosesAt] = useState("");
    const [error, setError] = useState<string | null>(null);
    // The option added last (Enter or "Add option") gets the cursor.
    const [focusKey, setFocusKey] = useState<string | null>(null);
    const addOption = () => { const o = blank(); setOptions((l) => [...l, o]); setFocusKey(o.key); };
    // Editors always see the counts (owner / docs.polls.update), so total_voters is set here.
    const hasVotes = !!poll && (poll.total_voters ?? 0) > 0;

    useEffect(() => {
        if (!open) return;
        setError(null);
        setFocusKey(null);
        setQuestion(poll?.question ?? "");
        setDescription(poll?.description ?? "");
        setOptions(poll ? poll.options.map((o) => ({ key: o.id, id: o.id, label: o.label, votes: o.vote_count ?? 0 })) : [blank(), blank()]);
        setMultiple(poll?.allow_multiple ?? false);
        setMaxChoices(poll?.max_choices ? String(poll.max_choices) : "");
        setAnonymous(poll?.is_anonymous ?? false);
        setVisibility(poll?.results_visibility ?? "ALWAYS");
        setChangeable(poll?.allow_vote_change ?? true);
        setClosesAt(toLocalInput(poll?.closes_at ?? null));
    }, [open, poll]);

    const filled = options.filter((o) => o.label.trim());
    const labels = filled.map((o) => o.label.trim().toLowerCase());
    const duplicate = new Set(labels).size !== labels.length;
    const max = maxChoices ? Number(maxChoices) : null;
    const maxInvalid = multiple && max !== null && (!Number.isInteger(max) || max < 2 || max > filled.length);
    const valid = !!question.trim() && filled.length >= 2 && !duplicate && !maxInvalid;

    const submit = () => {
        setError(null);
        const dto: PollInput = {
            question: question.trim(),
            description: description.trim() || undefined,
            options: filled.map((o) => ({ ...(o.id && { id: o.id }), label: o.label.trim() })),
            allow_multiple: multiple,
            max_choices: multiple ? max : null,
            is_anonymous: anonymous,
            results_visibility: visibility,
            allow_vote_change: changeable,
            closes_at: closesAt ? new Date(closesAt).toISOString() : null,
        };
        const done = { onSuccess: (p: WikiPoll) => { onOpenChange(false); onSaved?.(p); }, onError: (e: unknown) => setError(errorMessage(e)) };
        if (poll) update.mutate({ id: poll.id, ...dto }, done);
        else create.mutate({ ...dto, ...(channelId && { created_in_channel_id: channelId }) }, done);
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{poll ? "Edit poll" : "New poll"}</DialogTitle>
                    <DialogDescription>{channelId ? "The poll is shared in this conversation. People vote right in the chat." : "Ask one question with 2–20 options."}</DialogDescription>
                    {note && <p className="text-xs text-warning">{note}</p>}
                </DialogHeader>
                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="poll-question">Question</Label>
                        <Input id="poll-question" autoFocus value={question} maxLength={300} onChange={(e) => setQuestion(e.target.value)} placeholder="When should we hold the team offsite?" />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="poll-description">Description (optional)</Label>
                        <Textarea id="poll-description" rows={2} value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label>Options</Label>
                        <ol className="space-y-1.5">
                            {options.map((o, i) => (
                                <li key={o.key} className="flex items-center gap-2">
                                    <div className="min-w-0 flex-1">
                                        <Input
                                            autoFocus={o.key === focusKey}
                                            value={o.label}
                                            maxLength={200}
                                            aria-label={`Option ${i + 1}`}
                                            placeholder={`Option ${i + 1}`}
                                            onChange={(e) => setOptions((l) => l.map((x) => (x.key === o.key ? { ...x, label: e.target.value } : x)))}
                                            onKeyDown={(e) => { if (e.key === "Enter" && i === options.length - 1 && options.length < MAX_OPTIONS) { e.preventDefault(); addOption(); } }}
                                        />
                                    </div>
                                    <Button size="icon" variant="ghost" aria-label={`Remove option ${i + 1}`} title={o.votes ? "This option has votes. Rename it instead." : undefined} disabled={options.length <= 2 || !!o.votes} onClick={() => setOptions((l) => l.filter((x) => x.key !== o.key))}><X /></Button>
                                </li>
                            ))}
                        </ol>
                        {options.length < MAX_OPTIONS && <Button size="sm" variant="outline" onClick={addOption}><Plus /> Add option</Button>}
                        {duplicate && <p role="alert" className="text-xs text-destructive">Two options have the same label.</p>}
                    </div>
                    <div className="space-y-3 rounded-lg border border-border p-3">
                        <div className="flex items-center justify-between gap-3">
                            <Label htmlFor="poll-multiple" className="font-normal">Allow more than one choice</Label>
                            <Switch id="poll-multiple" checked={multiple} disabled={hasVotes} onCheckedChange={setMultiple} />
                        </div>
                        {multiple && (
                            <div className="flex items-center justify-between gap-3">
                                <Label htmlFor="poll-max" className="font-normal">Most choices per voter (optional)</Label>
                                <Input id="poll-max" type="number" min={2} max={filled.length || 2} className="h-8 w-20" value={maxChoices} onChange={(e) => setMaxChoices(e.target.value)} aria-invalid={maxInvalid} />
                            </div>
                        )}
                        <div className="flex items-center justify-between gap-3">
                            <div><Label htmlFor="poll-anonymous" className="font-normal">Anonymous</Label><p className="text-xs text-muted-foreground">Nobody sees who voted for what.</p></div>
                            <Switch id="poll-anonymous" checked={anonymous} disabled={hasVotes} onCheckedChange={setAnonymous} />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <Label htmlFor="poll-change" className="font-normal">Voters can change their vote</Label>
                            <Switch id="poll-change" checked={changeable} onCheckedChange={setChangeable} />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <Label className="font-normal">Show results</Label>
                            <Select value={visibility} onValueChange={(v) => setVisibility(v as WikiPollResultsVisibility)}>
                                <SelectTrigger className="h-8 w-44" aria-label="Show results"><SelectValue /></SelectTrigger>
                                <SelectContent>{WikiPollResultsVisibilityOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <Label htmlFor="poll-closes" className="font-normal">Closes at (optional)</Label>
                            <Input id="poll-closes" type="datetime-local" className="h-8 w-52" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
                        </div>
                        {hasVotes && <p className="text-xs text-muted-foreground">People have voted, so choice mode and anonymity can no longer change.</p>}
                    </div>
                    {error && <p role="alert" className="text-[13px] text-destructive">{error}</p>}
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
                    <Button disabled={!valid} loading={saving} onClick={submit}>{poll ? "Save" : channelId ? "Create and share" : "Create poll"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
