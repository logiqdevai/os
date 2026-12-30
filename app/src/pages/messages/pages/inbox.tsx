import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, AtSign, Bookmark, CalendarClock, ChevronLeft, CheckCheck, Hash, Lock, MessagesSquare, Plus, Search, SendHorizontal, Timer, Trash2, Users } from "lucide-react";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { toast } from "@/hooks/use-toast";
import { DateTimeDialog, formatDuration } from "../components/message-timing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Can } from "@/components/access/can";
import { useListParams } from "@/hooks/use-list-params";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useBrowseChannels, useJoinChannel, useMyArchivedChannels, useMarkMentionsRead, useMentions, useMessageSearch, useSavedMessages, useSetSaved, useThreadsInbox, useScheduledMessages, useRescheduleMessage, useCancelScheduled } from "@/features/messaging/hooks/use-messaging";
import type { ChannelSummary, MessageWithChannel } from "@/features/messaging/interfaces/messaging.interfaces";
import { ChannelArchivedFilterOptions } from "@/config/constants/dropdowns/messaging/messaging.options";
import { MessageContent, MessagePreviewText } from "../components/encryption/encrypted-content";
import { PersonAvatar } from "../components/person-avatar";
import { MessagesPaths } from "../messages-paths";

function InboxShell({ title, icon: Icon, actions, children }: { title: string; icon: typeof AtSign; actions?: ReactNode; children: ReactNode }) {
    const navigate = useNavigate();
    usePageMetadata({ title });
    return (
        <div className="flex h-full min-w-0 flex-1 flex-col">
            <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-2 md:px-4">
                <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => navigate(MessagesPaths.root)} aria-label="Back to channels"><ChevronLeft /></Button>
                <Icon className="size-4 text-muted-foreground" />
                <h1 className="flex-1 truncate text-sm font-semibold text-foreground">{title}</h1>
                {actions}
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
    );
}

const channelName = (m: MessageWithChannel) => (m.channel.kind === "DIRECT" || m.channel.kind === "GROUP_DIRECT" ? "Direct message" : `#${m.channel.name ?? m.channel.slug}`);

/** A message card that opens the conversation (or the thread for replies; `thread` opens the message's own thread). */
function MessageCard({ message, extra, unread, thread }: { message: MessageWithChannel; extra?: ReactNode; unread?: boolean; thread?: boolean }) {
    const rootId = thread ? message.id : message.parent_message_id;
    const to = rootId ? MessagesPaths.thread(message.channel_id, rootId) : MessagesPaths.channel(message.channel_id);
    return (
        <Link to={to} className={cn("flex gap-3 border-b border-border-soft px-4 py-3 transition-colors hover:bg-accent/40", unread && "bg-info-soft/40")}>
            <PersonAvatar name={message.author?.name ?? "Unknown"} src={message.author?.profile_photo_url} />
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
                    <span className="text-[13px] font-semibold text-foreground">{message.author?.name ?? "Unknown"}</span>
                    <span>{channelName(message)}</span>
                    <span>{formatDateTime(message.created_at)}</span>
                    {message.parent_message_id && <span>· in a thread</span>}
                </div>
                <MessageContent message={message} bodyClassName="line-clamp-4" showAttachments={false} />
                {extra}
            </div>
        </Link>
    );
}

const ListSkeleton = () => <div className="space-y-3 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>;

/** /messages/threads — threads you started, replied to or follow. @api GET /messaging/threads */
export function ThreadsInboxPage() {
    const threads = useThreadsInbox();
    return (
        <InboxShell title="Threads" icon={MessagesSquare}>
            {threads.isPending ? <ListSkeleton /> : threads.error ? <ErrorState error={threads.error} onRetry={() => threads.refetch()} /> : threads.data.data.length === 0 ? (
                <EmptyState icon={MessagesSquare} title="No threads yet" description="Threads you start, reply to or follow show up here." />
            ) : (
                threads.data.data.map((t) => (
                    <MessageCard
                        key={t.root.id}
                        message={t.root}
                        unread={t.unread}
                        thread
                        extra={
                            <div className="mt-1.5 space-y-1 border-l-2 border-border pl-3">
                                {t.last_replies.map((r) => (
                                    <div key={r.id} className="text-[13px]"><span className="font-medium text-foreground">{r.author?.name}: </span><span className="text-muted-foreground"><MessagePreviewText message={r} /></span></div>
                                ))}
                                <div className="text-xs font-medium text-primary">{t.root.reply_count} {t.root.reply_count === 1 ? "reply" : "replies"}{t.unread && " · new"}</div>
                            </div>
                        }
                    />
                ))
            )}
        </InboxShell>
    );
}

/** /messages/mentions — messages that mention you. @api GET /messaging/mentions · POST /messaging/mentions/read */
export function MentionsPage() {
    const mentions = useMentions();
    const markAll = useMarkMentionsRead();
    const unread = mentions.data?.data.some((m) => !m.read_at);
    return (
        <InboxShell
            title="Mentions"
            icon={AtSign}
            actions={unread && <Button variant="ghost" size="sm" loading={markAll.isPending} onClick={() => markAll.mutate(undefined)}><CheckCheck /> Mark all read</Button>}
        >
            {mentions.isPending ? <ListSkeleton /> : mentions.error ? <ErrorState error={mentions.error} onRetry={() => mentions.refetch()} /> : mentions.data.data.length === 0 ? (
                <EmptyState icon={AtSign} title="No mentions" description="When someone @mentions you, it shows up here." />
            ) : (
                mentions.data.data.map((m) => <MessageCard key={m.id} message={m.message} unread={!m.read_at} />)
            )}
        </InboxShell>
    );
}

/** /messages/saved — your bookmarked messages. @api GET /messaging/saved · DELETE /messaging/messages/:id/save */
export function SavedPage() {
    const saved = useSavedMessages();
    const setSaved = useSetSaved();
    return (
        <InboxShell title="Saved" icon={Bookmark}>
            {saved.isPending ? <ListSkeleton /> : saved.error ? <ErrorState error={saved.error} onRetry={() => saved.refetch()} /> : saved.data.data.length === 0 ? (
                <EmptyState icon={Bookmark} title="Nothing saved" description="Save messages to come back to them later." />
            ) : (
                saved.data.data.map((s) => (
                    <div key={s.id} className="relative">
                        <MessageCard message={s.message} extra={<div className="mt-1 text-xs text-muted-foreground">Saved {formatRelative(s.saved_at)}</div>} />
                        <Button
                            variant="ghost"
                            size="sm"
                            className="absolute right-3 top-3"
                            onClick={() => setSaved.mutate({ id: s.message.id, saved: false, channel_id: s.message.channel_id })}
                        >
                            Remove
                        </Button>
                    </div>
                ))
            )}
        </InboxShell>
    );
}

/** /messages/search — full-text search in conversations you can read. @api GET /messaging/search?q= */
export function SearchPage() {
    const [q, setQ] = useState("");
    const [debounced, setDebounced] = useState("");
    const search = useMessageSearch({ q: debounced });
    return (
        <InboxShell title="Search messages" icon={Search}>
            <form className="sticky top-0 z-10 border-b border-border bg-background p-3" onSubmit={(e) => { e.preventDefault(); setDebounced(q); }}>
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input autoFocus value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length >= 2) setDebounced(e.target.value); }} placeholder="Search messages…" className="pl-8" aria-label="Search messages" />
                </div>
            </form>
            {debounced.trim().length < 2 ? (
                <EmptyState icon={Search} title="Search your conversations" description="Type at least two characters. Only channels and DMs you can read are searched." />
            ) : search.isPending ? <ListSkeleton /> : search.error ? <ErrorState error={search.error} onRetry={() => search.refetch()} /> : search.data.data.length === 0 ? (
                <EmptyState icon={Search} title="No results" description={`Nothing matches “${debounced}”.`} />
            ) : (
                search.data.data.map((m) => <MessageCard key={m.id} message={m} />)
            )}
        </InboxShell>
    );
}

/**
 * /messages/channels — browse and join public channels; the Archived view lists archived channels (open ones plus the
 * private ones you are in) so a channel admin can open one and unarchive it from its menu.
 * @perm messaging.channels.read · create messaging.channels.create · @api GET /messaging/channels/browse?archived= · GET /messaging/channels?archived=true
 */
export function BrowseChannelsPage({ onCreate }: { onCreate: () => void }) {
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams({ limit: 30 });
    const archived = filters.archived === "true";
    const browse = useBrowseChannels(params);
    const mine = useMyArchivedChannels(archived);
    const join = useJoinChannel();
    const navigate = useNavigate();
    const listed = new Set(browse.data?.data.map((c) => c.id));
    const term = search.trim().toLowerCase();
    /** My archived channels the browser does not show (private), matched against the search on the client. */
    const privateArchived = (mine.data ?? []).filter((c) => !listed.has(c.id) && (!term || (c.name ?? c.label).toLowerCase().includes(term)));
    const channelRow = (c: ChannelSummary & { is_member: boolean }, action?: ReactNode) => (
        <li key={c.id} className="flex items-center gap-3 border-b border-border-soft px-4 py-3">
            {c.kind === "PRIVATE" ? <Lock className="size-4 shrink-0 text-muted-foreground" /> : <Hash className="size-4 shrink-0 text-muted-foreground" />}
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => navigate(MessagesPaths.channel(c.id))}>
                <div className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                    <span className="truncate">{c.name}</span>
                    {c.is_member && <Badge variant="success">Joined</Badge>}
                    {c.status === "ARCHIVED" && <Badge variant="warning">Archived</Badge>}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                    <Users className="mr-1 inline size-3" />{formatNumber(c.member_count)} · {c.description ?? c.topic ?? "No description"}
                </div>
            </button>
            {action}
        </li>
    );
    return (
        <InboxShell
            title="Browse channels"
            icon={Hash}
            actions={<Can permission="messaging.channels.create"><Button size="sm" onClick={onCreate}><Plus /> Create</Button></Can>}
        >
            <div className="flex gap-2 border-b border-border p-3">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search channels…" className="pl-8" aria-label="Search channels" />
                </div>
                <Select value={archived ? "true" : "all"} onValueChange={(v) => setFilter("archived", v)}>
                    <SelectTrigger className="w-32" aria-label="Active or archived channels"><SelectValue /></SelectTrigger>
                    <SelectContent>{ChannelArchivedFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </div>
            {archived && <p className="border-b border-border-soft px-4 py-2 text-xs text-muted-foreground">Archived channels are read-only. Channel admins can open one and choose Unarchive in its menu.</p>}
            {browse.isPending || (archived && mine.isPending) ? <ListSkeleton /> : browse.error ? <ErrorState error={browse.error} onRetry={() => browse.refetch()} /> : browse.data.data.length === 0 && privateArchived.length === 0 ? (
                archived
                    ? <EmptyState icon={Hash} title={search ? "No archived channels match" : "No archived channels"} description="Channels you archive stay here, read-only, until someone unarchives them." />
                    : <EmptyState icon={Hash} title={search ? "No channels match" : "No channels yet"} description="Create the first channel for your team." />
            ) : (
                <>
                    <ul>
                        {browse.data.data.map((c) => channelRow(c, !c.is_member && c.status === "ACTIVE" && (
                            <Button size="sm" variant="outline" loading={join.isPending && join.variables === c.id} onClick={() => join.mutate(c.id, { onSuccess: () => navigate(MessagesPaths.channel(c.id)) })}>
                                Join
                            </Button>
                        )))}
                        {archived && privateArchived.map((c) => channelRow({ ...c, is_member: true }))}
                    </ul>
                    {browse.data.pagination.total_pages > 1 && <div className="p-3"><Pagination currentPage={browse.data.pagination.page} totalPages={browse.data.pagination.total_pages} onPageChange={setPage} /></div>}
                </>
            )}
        </InboxShell>
    );
}

/** Why a scheduled message was not sent (API failure_reason codes). */
const SCHEDULE_FAILURES: Record<string, string> = {
    author_inactive: "You are no longer active in this organization.",
    not_member: "You are no longer in this conversation.",
    channel_archived: "The conversation was archived.",
    thread_deleted: "The thread was deleted.",
    key_rotated: "The conversation key changed (someone left or reset their keys). Copy the text and send it again.",
    encrypted_conversation: "The conversation became end-to-end encrypted. Send it again from the conversation.",
    encryption_turned_off: "End-to-end encryption was turned off in this channel. Send it again from the conversation.",
};

/**
 * /messages/scheduled — 12 §11 my messages waiting to be sent (and ones whose delivery failed): send now, reschedule, cancel.
 * Only the author sees them; they appear in the conversation when sent.
 * @api GET /messaging/scheduled · PATCH /messaging/messages/:id/schedule · DELETE /messaging/messages/:id
 * @mcp messaging_messages_scheduled · messaging_messages_reschedule · messaging_messages_delete
 * @perm messaging.messages.read (list) · messaging.messages.schedule (reschedule)
 * @audit message.rescheduled · message.schedule_cancelled · message.schedule_failed
 */
export function ScheduledPage() {
    const scheduled = useScheduledMessages();
    const reschedule = useRescheduleMessage();
    const cancel = useCancelScheduled();
    const [moving, setMoving] = useState<MessageWithChannel | null>(null);
    const [cancelling, setCancelling] = useState<MessageWithChannel | null>(null);
    return (
        <InboxShell title="Scheduled" icon={CalendarClock}>
            {scheduled.isPending ? <ListSkeleton /> : scheduled.error ? <ErrorState error={scheduled.error} onRetry={() => scheduled.refetch()} /> : scheduled.data.data.length === 0 ? (
                <EmptyState icon={CalendarClock} title="No scheduled messages" description="Use the arrow next to Send to send a message later." />
            ) : (
                scheduled.data.data.map((m) => {
                    const failed = m.status === "FAILED";
                    return (
                        <div key={m.id} className="border-b border-border-soft px-4 py-3">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                <Link to={MessagesPaths.channel(m.channel_id)} className="text-[13px] font-semibold text-foreground hover:underline">{channelName(m)}</Link>
                                {m.parent_message_id && <span>· in a thread</span>}
                                {failed ? (
                                    <Badge variant="destructive" className="gap-1"><AlertTriangle className="size-3" /> Not sent</Badge>
                                ) : (
                                    <span className="flex items-center gap-1"><CalendarClock className="size-3.5" /> Sends {m.scheduled_for ? formatDateTime(m.scheduled_for) : "soon"}</span>
                                )}
                                {m.is_encrypted && <span className="flex items-center gap-0.5 text-success"><Lock className="size-3" /> Encrypted</span>}
                                {(m.expire_after_seconds || m.expires_at) && (
                                    <span className="flex items-center gap-0.5 text-warning"><Timer className="size-3" /> {m.expire_after_seconds ? `Disappears ${formatDuration(m.expire_after_seconds)} after sending` : `Disappears ${formatDateTime(m.expires_at!)}`}</span>
                                )}
                            </div>
                            <div className="mt-1 text-[14px]"><MessageContent message={m} bodyClassName="line-clamp-4" showAttachments={false} /></div>
                            {failed && <p className="mt-1 text-xs text-danger">{SCHEDULE_FAILURES[m.failure_reason ?? ""] ?? "It could not be sent."}</p>}
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                <Can permission="messaging.messages.schedule">
                                    <Button size="sm" variant="outline" disabled={reschedule.isPending} onClick={() => reschedule.mutate({ id: m.id, scheduled_for: new Date().toISOString() }, { onSuccess: (r) => r.status === "SENT" && toast({ title: "Message sent" }) })}>
                                        <SendHorizontal /> Send now
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => setMoving(m)}><CalendarClock /> Reschedule</Button>
                                </Can>
                                <Button size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => setCancelling(m)}><Trash2 /> Delete</Button>
                            </div>
                        </div>
                    );
                })
            )}
            <DateTimeDialog
                open={!!moving}
                onOpenChange={(o) => !o && setMoving(null)}
                title="Reschedule message"
                description="It is sent at this time, as if you posted it then."
                confirmText="Reschedule"
                initial={moving?.scheduled_for && new Date(moving.scheduled_for).getTime() > Date.now() ? new Date(moving.scheduled_for) : undefined}
                onConfirm={(at) => moving && reschedule.mutate({ id: moving.id, scheduled_for: at.toISOString() }, { onSuccess: () => toast({ title: "Message rescheduled", description: `Sends ${formatDateTime(at.toISOString())}` }) })}
            />
            <ConfirmationDialog
                isOpen={!!cancelling}
                onClose={() => setCancelling(null)}
                title="Delete scheduled message?"
                description="It will not be sent. This cannot be undone."
                confirmText="Delete"
                variant="destructive"
                onConfirm={() => { if (cancelling) cancel.mutate({ id: cancelling.id }); setCancelling(null); }}
            />
        </InboxShell>
    );
}
