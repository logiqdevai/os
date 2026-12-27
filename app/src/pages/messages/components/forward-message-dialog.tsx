import { useMemo, useState } from "react";
import { Hash, Lock, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useForwardMessage, useMyChannels } from "@/features/messaging/hooks/use-messaging";
import type { Message, MyChannel } from "@/features/messaging/interfaces/messaging.interfaces";
import { MessagePreviewText } from "./encryption/encrypted-content";

const MAX_TARGETS = 10;

/**
 * 12 §11 Forward a message (not encrypted or self-destructing ones) to up to 10 conversations, with an optional comment.
 * End-to-end encrypted conversations are not offered: the server would have to hold the text there.
 * @api POST /messaging/messages/:id/forward · @mcp messaging_messages_forward · @perm messaging.messages.forward
 * @audit message.forwarded
 */
export function ForwardMessageDialog({ message, open, onOpenChange }: { message: Message; open: boolean; onOpenChange: (open: boolean) => void }) {
    const channels = useMyChannels().data?.data ?? [];
    const forward = useForwardMessage();
    const [search, setSearch] = useState("");
    const [picked, setPicked] = useState<string[]>([]);
    const [comment, setComment] = useState("");

    const targets = useMemo(() => {
        const q = search.trim().toLowerCase();
        return channels
            .filter((c) => c.status === "ACTIVE" && !c.is_encrypted)
            .filter((c) => !q || c.label.toLowerCase().includes(q));
    }, [channels, search]);
    const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_TARGETS ? p : [...p, id]));
    const close = (o: boolean) => {
        onOpenChange(o);
        if (!o) { setPicked([]); setComment(""); setSearch(""); }
    };
    const submit = () => forward.mutate(
        { id: message.id, channel_ids: picked, ...(comment.trim() && { comment: comment.trim() }) },
        { onSuccess: () => { toast({ title: picked.length === 1 ? "Message forwarded" : `Forwarded to ${picked.length} conversations` }); close(false); } },
    );

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-w-md" dirty={picked.length > 0 || !!comment}>
                <DialogHeader>
                    <DialogTitle>Forward message</DialogTitle>
                    <DialogDescription>Pick up to {MAX_TARGETS} conversations. Encrypted conversations are not listed.</DialogDescription>
                </DialogHeader>
                <div className="line-clamp-3 rounded-md border-l-2 border-border-strong bg-secondary px-3 py-2 text-[13px] text-muted-foreground">
                    <span className="font-medium text-foreground">{message.forwarded?.author_name ?? message.author?.name ?? "Message"}: </span>
                    <MessagePreviewText message={message} />
                </div>
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a conversation" className="pl-8" aria-label="Find a conversation" />
                </div>
                <div className="max-h-64 space-y-0.5 overflow-y-auto" role="group" aria-label="Conversations">
                    {targets.length === 0 && <p className="px-2 py-4 text-center text-sm text-muted-foreground">No conversations found.</p>}
                    {targets.map((c) => (
                        <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                            <Checkbox checked={picked.includes(c.id)} onCheckedChange={() => toggle(c.id)} disabled={!picked.includes(c.id) && picked.length >= MAX_TARGETS} />
                            <ChannelIcon channel={c} />
                            <span className="min-w-0 flex-1 truncate">{c.label}</span>
                        </label>
                    ))}
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="forward-comment">Add a comment (optional)</Label>
                    <Textarea id="forward-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Sent after the forwarded message" />
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => close(false)}>Cancel</Button>
                    <Button disabled={!picked.length || forward.isPending} onClick={submit}>{picked.length > 1 ? `Forward to ${picked.length}` : "Forward"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function ChannelIcon({ channel }: { channel: MyChannel }) {
    const cls = "size-4 shrink-0 text-muted-foreground";
    if (channel.kind === "DIRECT" || channel.kind === "GROUP_DIRECT") return <Users className={cls} />;
    if (channel.kind === "PRIVATE") return <Lock className={cls} />;
    return <Hash className={cls} />;
}
