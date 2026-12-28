import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { useChannelMembers } from "@/features/messaging/hooks/use-messaging";
import type { ChannelMemberRow } from "@/features/messaging/interfaces/messaging.interfaces";
import { useMessaging } from "./messaging-context";
import { PersonAvatar } from "./person-avatar";
import { MENTION_BROADCASTS } from "../utils/mention-broadcasts";


interface MentionDialogProps {
    channelId: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** A member row, or a broadcast key ("channel" | "here"). */
    onPick: (choice: { member: ChannelMemberRow } | { broadcast: string }) => void;
    /** Where focus goes when the dialog closes (the composer sends it back to the message field). */
    onCloseAutoFocus?: (e: Event) => void;
}

/**
 * Mention picker opened by the composer's @ button: searchable list of the people in this conversation
 * (GET /messaging/channels/:id/members, needs messaging.channels.read) plus @channel / @here.
 * External guests without a membership can't be mentioned, so they are left out.
 */
export function MentionDialog({ channelId, open, onOpenChange, onPick, onCloseAutoFocus }: MentionDialogProps) {
    const { myMembershipId, presenceOf } = useMessaging();
    const members = useChannelMembers(channelId, open);
    const people = (members.data?.data ?? []).filter((m) => m.membership_id && m.membership_id !== myMembershipId);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="gap-3 sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Mention someone</DialogTitle>
                    <DialogDescription>Pick a person in this conversation. They get notified when you send the message.</DialogDescription>
                </DialogHeader>
                {members.isPending ? (
                    <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : members.error ? (
                    <ErrorState error={members.error} onRetry={() => members.refetch()} />
                ) : (
                    <Command className="rounded-lg border border-border">
                        <CommandInput placeholder="Search people" autoFocus />
                        <CommandList className="max-h-80">
                            <CommandEmpty>No one found.</CommandEmpty>
                            {people.length > 0 && (
                                <CommandGroup heading="People">
                                    {people.map((m) => (
                                        <CommandItem key={m.id} value={`${m.name} ${m.email ?? ""} ${m.id}`} onSelect={() => onPick({ member: m })} className="gap-2">
                                            <PersonAvatar size="sm" name={m.name} src={m.profile_photo_url} presence={presenceOf(m.membership_id!)} />
                                            <span className="min-w-0 flex-1 truncate">{m.name}</span>
                                            <span className="truncate text-xs text-muted-foreground">{m.job_title ?? ""}</span>
                                        </CommandItem>
                                    ))}
                                </CommandGroup>
                            )}
                            <CommandGroup heading="Everyone">
                                {MENTION_BROADCASTS.map((b) => (
                                    <CommandItem key={b.key} value={b.label} onSelect={() => onPick({ broadcast: b.key })} className="gap-2">
                                        <span className="font-medium">{b.label}</span>
                                        <span className="truncate text-xs text-muted-foreground">{b.hint}</span>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                )}
            </DialogContent>
        </Dialog>
    );
}
