import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, ChevronLeft, LockKeyhole, LockOpen, FolderKanban, Hash, Info, Lock, LogOut, MoreHorizontal, Star, Trash2, Users, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConversationSkeleton, MessageRowsSkeleton } from "../components/messages-skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePermissions } from "@/hooks/use-permission";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
    flattenMessages, useChannel, useChannelMessages, useChannelPreferences, useDeleteGroupDm, useDisableEncryption, useEnableEncryption, useJoinChannel, useLeaveChannel, useMarkChannelRead, useSetChannelArchived,
} from "@/features/messaging/hooks/use-messaging";
import { typingKey } from "@/features/messaging/hooks/use-messaging-realtime";
import { Composer } from "../components/composer";
import { MessageList } from "../components/message-list";
import { KeyChangedBanner } from "../components/encryption/key-verification";
import { useChannelEncryption } from "@/features/messaging/hooks/use-encryption";
import { ChannelFilesPanel, ChannelPinsPanel, ChannelTabs, parseChannelTab, type ChannelTab } from "../components/channel-tabs";
import { ThreadPanel } from "../components/thread-panel";
import { TypingIndicator } from "../components/typing-indicator";
import { ChannelDetailsDialog, ChannelMembersDialog } from "../components/messaging-dialogs";
import { useMessaging } from "../components/messaging-context";
import { PersonAvatar } from "../components/person-avatar";
import { ActiveCallBar, StartHuddleButton } from "../components/call-bar";
import { useE2EE } from "../components/encryption/e2ee-context";
import { ConversationSearch } from "../components/search/conversation-search";
import { toast } from "@/hooks/use-toast";
import { Routes } from "@/routes/routes";

/**
 * /messages/c/:channelId(?thread=<rootId>)(&message=<id>) — one conversation (scrolled to `message` when given: search results, links): header, messages with day separators, composer, thread panel.
 * @perm messaging.messages.read · post messaging.messages.post · pin messaging.messages.pin · members messaging.channel_members.manage
 * Tabs (`?tab=`): Messages · Files (GET /:id/files) · Pins (GET /:id/pins).
 * @api GET /messaging/channels/:id · GET /:id/messages?before= · POST /:id/messages · POST /:id/read · realtime stream
 */
export default function ConversationPage() {
    const { channelId } = useParams();
    const [sp, setSp] = useSearchParams();
    const threadId = sp.get("thread") ?? undefined;
    /** 12 §30 — the message to scroll to: in the thread when `thread` is set, otherwise in the channel. */
    const focusId = sp.get("message") ?? undefined;
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const { can } = usePermissions();
    const { setActiveChannel, watchChannel, typing, myMembershipId, presenceOf } = useMessaging();
    const channel = useChannel(channelId);
    const messages = useChannelMessages(channelId);
    const markRead = useMarkChannelRead();
    const join = useJoinChannel();
    const leave = useLeaveChannel();
    const archive = useSetChannelArchived();
    const prefs = useChannelPreferences();
    const deleteGroup = useDeleteGroupDm();
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [membersOpen, setMembersOpen] = useState(false);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [confirmLeave, setConfirmLeave] = useState(false);
    const [confirmEncrypt, setConfirmEncrypt] = useState(false);
    const enableEncryption = useEnableEncryption();
    const disableEncryption = useDisableEncryption();
    const [confirmDecrypt, setConfirmDecrypt] = useState(false);
    const e2ee = useE2EE();
    const tab = parseChannelTab(sp.get("tab"));
    const c = channel.data;
    usePageMetadata({ title: c ? (c.kind === "PUBLIC" || c.kind === "PRIVATE" ? `#${c.label}` : c.label) : "Messages" });

    const list = flattenMessages(messages.data);
    const lastId = [...list].reverse().find((m) => !m.pending)?.id;
    const { mutate: markChannel } = markRead;

    useEffect(() => {
        if (!channelId) return;
        setActiveChannel(channelId);
        return () => setActiveChannel(null);
    }, [channelId, setActiveChannel]);

    useEffect(() => {
        if (c && !c.is_member && channelId) watchChannel(channelId);
    }, [c, channelId, watchChannel]);

    // 12 §56 — opening an encrypted conversation shares keys with members who still need them (new members, history restore).
    const usesKeys = !!c && (c.is_encrypted || c.current_key_epoch > 0) && c.is_member;
    const { status: e2eeStatus, syncChannel } = e2ee;
    const keyState = useChannelEncryption(channelId, usesKeys);
    useEffect(() => {
        if (channelId && usesKeys && e2eeStatus === "ready") void syncChannel(channelId).catch(() => undefined);
    }, [channelId, usesKeys, e2eeStatus, syncChannel]);

    // 12 §30 — jump to a message: load older pages until it is there (then MessageList scrolls to it).
    const { hasNextPage, isFetchingNextPage, fetchNextPage, isPending: messagesPending } = messages;
    const missingNotified = useRef<string | null>(null);
    const channelFocus = focusId && !threadId ? focusId : undefined;
    const focusLoaded = !!channelFocus && list.some((m) => m.id === channelFocus);
    useEffect(() => {
        if (!channelFocus || focusLoaded || messagesPending || isFetchingNextPage) return;
        if (hasNextPage) void fetchNextPage();
        else if (missingNotified.current !== channelFocus) {
            missingNotified.current = channelFocus;
            toast({ title: "Message not found", description: "It may have been deleted, or you can no longer see it.", variant: "destructive" });
        }
    }, [channelFocus, focusLoaded, messagesPending, isFetchingNextPage, hasNextPage, fetchNextPage]);

    useEffect(() => {
        if (!channelId || !lastId || !c?.is_member || lastId.startsWith("tmp-")) return;
        const t = setTimeout(() => markChannel({ id: channelId, message_id: lastId }), 400);
        return () => clearTimeout(t);
    }, [channelId, lastId, c?.is_member, markChannel]);

    if (channel.isPending) {
        return <ConversationSkeleton />;
    }
    if (channel.error || !c) return <div className="p-4"><ErrorState error={channel.error} onRetry={() => channel.refetch()} /></div>;

    const isDm = c.kind === "DIRECT" || c.kind === "GROUP_DIRECT";
    const archived = c.status === "ARCHIVED";
    const canPost = c.can_post && c.is_member && !archived && can("messaging.messages.post");
    const other = c.kind === "DIRECT" ? c.participants.find((p) => p.membership_id !== myMembershipId) : undefined;
    const muted = !!c.muted_until && new Date(c.muted_until) > new Date();
    const closeThread = () => setSp((p) => { const n = new URLSearchParams(p); n.delete("thread"); return n; }, { replace: true });
    const openThread = (rootId: string) => setSp((p) => { const n = new URLSearchParams(p); n.set("thread", rootId); return n; });
    const setTab = (next: ChannelTab) => setSp((p) => { const n = new URLSearchParams(p); if (next === "messages") n.delete("tab"); else n.set("tab", next); return n; }, { replace: true });
    const Icon = c.kind === "PRIVATE" ? Lock : Hash;
    const title = isDm ? c.label : c.name ?? c.label;
    /** @perm messaging.encryption.use (+ channel owner / admin for channels) · @api POST /messaging/channels/:id/encryption */
    const canEncrypt = !c.is_encrypted && c.is_member && !archived && (isDm || c.can_manage) && e2ee.canUse && !!e2ee.policy?.enabled
        && (e2ee.policy.allowed_kinds as string[]).includes(c.kind) && e2ee.status !== "unsupported";
    /** 12 §56 — the same people who may turn it on may turn it off (not limited by the organization policy). */
    const canDecrypt = c.is_encrypted && c.is_member && !archived && (isDm || c.can_manage) && e2ee.canUse;
    const startEncrypt = () => (e2ee.status === "ready" ? setConfirmEncrypt(true) : e2ee.openDialog());

    const intro = (
        <div className="px-4 pb-4 pt-6">
            {isDm ? (
                <div className="flex items-center gap-3">
                    {other && <PersonAvatar name={other.name} src={other.profile_photo_url} presence={presenceOf(other.membership_id)} />}
                    <div>
                        <div className="text-base font-semibold text-foreground">{c.label}</div>
                        <p className="text-[13px] text-muted-foreground">This is the start of your conversation{other ? ` with ${other.name}` : ""}.</p>
                    </div>
                </div>
            ) : (
                <>
                    <div className="flex items-center gap-1.5 text-lg font-semibold text-foreground"><Icon className="size-5" /> {c.name}</div>
                    <p className="mt-1 text-[13px] text-muted-foreground">Created {formatDate(c.created_at)}. {c.description ?? "This is the very beginning of the channel."}</p>
                </>
            )}
            {c.is_encrypted && (
                <p className="mt-2 flex items-center gap-1.5 text-[13px] text-success"><LockKeyhole className="size-4" /> Messages here are end-to-end encrypted. Only the people in this conversation can read them.</p>
            )}
        </div>
    );

    const conversation = (
        <div className="flex h-full min-w-0 flex-1 flex-col">
            <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-2 md:px-4">
                <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => navigate(Routes.messages.root)} aria-label="Back to channels"><ChevronLeft /></Button>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[17px] font-bold text-foreground">
                        {isDm ? other && <PersonAvatar size="sm" name={other.name} src={other.profile_photo_url} presence={presenceOf(other.membership_id)} /> : <Icon className="size-4 shrink-0" />}
                        <span className="truncate">{title}</span>
                        {archived && <span className="rounded-xs bg-secondary px-1.5 text-[11px] font-medium text-muted-foreground">Archived</span>}
                        {c.is_encrypted && <span className="inline-flex shrink-0 items-center gap-1 rounded-xs bg-success-soft px-1.5 text-[11px] font-medium text-success" title="End-to-end encrypted"><LockKeyhole className="size-3" /> Encrypted</span>}
                        {c.project && (
                            <Link to={Routes.projects.project(c.project.id)} className="inline-flex shrink-0 items-center gap-1 rounded-xs bg-info-soft px-1.5 text-[11px] font-medium text-info hover:underline" title={`Channel for project ${c.project.name}`}>
                                <FolderKanban className="size-3" /> {c.project.code ?? c.project.name}
                            </Link>
                        )}
                        {c.team && <span className="inline-flex shrink-0 items-center gap-1 rounded-xs bg-secondary px-1.5 text-[11px] font-medium text-muted-foreground" title={`Channel for team ${c.team.name}`}><Users className="size-3" /> {c.team.name}</span>}
                        {c.is_confidential && <span className="rounded-xs bg-danger-soft px-1.5 text-[11px] font-medium text-danger">Confidential</span>}
                    </div>
                    {c.topic && <div className="truncate text-xs text-muted-foreground">{c.topic}</div>}
                </div>
                {c.is_member && (
                    <Button variant="ghost" size="icon-sm" aria-label={c.is_favorite ? "Remove from favorites" : "Add to favorites"} onClick={() => prefs.mutate({ id: c.id, is_favorite: !c.is_favorite })}>
                        <Star className={cn(c.is_favorite && "fill-current text-warning")} />
                    </Button>
                )}
                <ConversationSearch channel={c} messages={list} myMembershipId={myMembershipId} />
                {c.is_member && <StartHuddleButton channelId={c.id} disabled={archived} />}
                <Button variant="ghost" size="sm" onClick={() => setMembersOpen(true)} aria-label="Members"><Users /> <span className="tabular">{c.member_count}</span></Button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Conversation settings"><MoreHorizontal /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        {c.is_member && (
                            <DropdownMenuItem onSelect={() => prefs.mutate({ id: c.id, muted_until: muted ? null : new Date("2999-12-31").toISOString() })}>
                                {muted ? <Volume2 /> : <VolumeX />} {muted ? "Unmute" : "Mute"}
                            </DropdownMenuItem>
                        )}
                        {!isDm && c.can_manage && <DropdownMenuItem onSelect={() => setDetailsOpen(true)}><Info /> Edit channel details</DropdownMenuItem>}
                        {canEncrypt && <DropdownMenuItem onSelect={startEncrypt}><LockKeyhole /> Turn on encryption</DropdownMenuItem>}
                        {/* @api DELETE /messaging/channels/:id/encryption · @perm messaging.encryption.use (+ channel admin) · @audit messaging.channel.encryption_disabled */}
                        {canDecrypt && <DropdownMenuItem onSelect={() => setConfirmDecrypt(true)}><LockOpen /> Turn off encryption</DropdownMenuItem>}
                        {!isDm && c.can_manage && (
                            <DropdownMenuItem onSelect={() => archive.mutate({ id: c.id, archived: !archived })}>
                                {archived ? <ArchiveRestore /> : <Archive />} {archived ? "Unarchive" : "Archive channel"}
                            </DropdownMenuItem>
                        )}
                        {!isDm && c.is_member && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setConfirmLeave(true)}><LogOut /> Leave channel</DropdownMenuItem>
                            </>
                        )}
                        {c.kind === "GROUP_DIRECT" && c.can_manage && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setConfirmDelete(true)}><Trash2 /> Delete conversation</DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </header>
            <ChannelTabs value={tab} onChange={setTab} pinCount={c.pin_count} />
            <ActiveCallBar channelId={c.id} myMembershipId={myMembershipId ?? null} />
            {usesKeys && <KeyChangedBanner state={keyState.data} />}

            {tab === "files" ? (
                <ChannelFilesPanel channelId={c.id} onOpenMessage={(f) => (f.parent_message_id ? setSp(new URLSearchParams({ thread: f.parent_message_id })) : setTab("messages"))} />
            ) : tab === "pins" ? (
                <ChannelPinsPanel channelId={c.id} />
            ) : messages.error ? (
                <div className="flex-1 p-4"><ErrorState error={messages.error} onRetry={() => messages.refetch()} /></div>
            ) : messages.isPending ? (
                <MessageRowsSkeleton />
            ) : (
                <MessageList
                    key={c.id}
                    messages={list}
                    canPost={canPost}
                    onOpenThread={openThread}
                    hasMore={messages.hasNextPage}
                    loadingMore={messages.isFetchingNextPage}
                    onLoadMore={() => messages.fetchNextPage()}
                    header={intro}
                    focusId={channelFocus}
                />
            )}

            {tab === "messages" && <div className="shrink-0 px-2 pb-2 md:px-4 md:pb-4">
                <TypingIndicator people={typing[typingKey(c.id)] ?? []} />
                {!c.is_member && !isDm && !archived ? (
                    <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-card p-3 text-center sm:flex-row sm:justify-between sm:text-left">
                        <span className="text-[13px] text-muted-foreground">You are viewing #{c.name}. Join to post and get notified.</span>
                        <Button size="sm" loading={join.isPending} onClick={() => join.mutate(c.id)}>Join channel</Button>
                    </div>
                ) : (
                    <Composer
                        key={c.id}
                        channelId={c.id}
                        placeholder={isDm ? `Message ${c.label}` : `Message #${c.name}`}
                        disabled={!canPost}
                        disabledReason={archived ? "This channel is archived and read-only." : "Only some members can post in this channel."}
                        autoFocus={!isMobile}
                    />
                )}
            </div>}
        </div>
    );

    return (
        <div className="flex h-full min-h-0">
            {conversation}
            {threadId && !isMobile && (
                <aside className="hidden w-[380px] shrink-0 border-l border-border md:block xl:w-[420px]">
                    <ThreadPanel rootId={threadId} channelLabel={isDm ? c.label : `#${c.name}`} canPost={canPost} onClose={closeThread} focusId={focusId} />
                </aside>
            )}
            {isMobile && (
                <Sheet open={!!threadId} onOpenChange={(o) => !o && closeThread()}>
                    <SheetContent side="right" className="w-full p-0 sm:max-w-full">
                        <SheetTitle className="sr-only">Thread</SheetTitle>
                        {threadId && <ThreadPanel rootId={threadId} channelLabel={isDm ? c.label : `#${c.name}`} canPost={canPost} onClose={closeThread} focusId={focusId} />}
                    </SheetContent>
                </Sheet>
            )}
            <ChannelMembersDialog channel={c} open={membersOpen} onOpenChange={setMembersOpen} />
            {!isDm && <ChannelDetailsDialog channel={c} open={detailsOpen} onOpenChange={setDetailsOpen} />}
            <ConfirmationDialog
                isOpen={confirmLeave}
                onClose={() => setConfirmLeave(false)}
                title={`Leave #${c.name}?`}
                description={c.kind === "PRIVATE" ? "You will need an invitation to come back." : "You can join again from Browse channels."}
                confirmText="Leave"
                variant="destructive"
                onConfirm={() => { leave.mutate(c.id); setConfirmLeave(false); navigate(Routes.messages.root); }}
            />
            <ConfirmationDialog
                isOpen={confirmEncrypt}
                onClose={() => setConfirmEncrypt(false)}
                title="Turn on end-to-end encryption?"
                description="New messages can only be read by the people in this conversation. Earlier messages stay as they are. Search, AI, apps and integrations can no longer read new messages. You can turn it off again later."
                confirmText="Turn on encryption"
                onConfirm={() => { enableEncryption.mutate({ id: c.id }); setConfirmEncrypt(false); }}
            />
            <ConfirmationDialog
                isOpen={confirmDecrypt}
                onClose={() => setConfirmDecrypt(false)}
                title="Turn off end-to-end encryption?"
                description="New messages are stored unencrypted, so admins, search, AI, apps and integrations can read them. Earlier encrypted messages stay encrypted and readable only by the people who hold the keys. Everyone in the conversation sees that you turned it off."
                confirmText="Turn off encryption"
                variant="destructive"
                onConfirm={() => { disableEncryption.mutate(c.id); setConfirmDecrypt(false); }}
            />
            <ConfirmationDialog
                isOpen={confirmDelete}
                onClose={() => setConfirmDelete(false)}
                title="Delete this conversation?"
                description="It is removed for everyone in it. This cannot be undone."
                confirmText="Delete"
                variant="destructive"
                onConfirm={() => { deleteGroup.mutate(c.id); setConfirmDelete(false); navigate(Routes.messages.root); }}
            />
        </div>
    );
}

export function ConversationNotSelected() {
    return (
        <div className="hidden h-full flex-1 items-center justify-center md:flex">
            <EmptyState icon={Hash} title="Pick a conversation" description={<>Choose a channel or a person on the left, or <Link className="text-primary hover:underline" to={Routes.messages.browse}>browse channels</Link>.</>} />
        </div>
    );
}
