import { useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { AtSign, Bookmark, CalendarClock, ChevronDown, Hash, Headphones, KeyRound, Loader2, Lock, LockKeyhole, MessagesSquare, Plus, Search, Shield, SquarePen } from "lucide-react";
import { useE2EE } from "./encryption/e2ee-context";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { Can } from "@/components/access/can";
import { usePermissions } from "@/hooks/use-permission";
import { MESSAGING_ADMIN_LINKS } from "../pages/admin/admin-nav";
import { cn } from "@/lib/utils";
import { useMyChannels, useOpenDm, useScheduledMessages } from "@/features/messaging/hooks/use-messaging";
import type { DirectoryMember, MyChannel } from "@/features/messaging/interfaces/messaging.interfaces";

import { useMessaging } from "./messaging-context";
import { PersonAvatar } from "./person-avatar";
import { Routes } from "@/routes/routes";

const isDm = (c: MyChannel) => c.kind === "DIRECT" || c.kind === "GROUP_DIRECT";

function ChannelIcon({ channel }: { channel: MyChannel }) {
    const { presenceOf, myMembershipId } = useMessaging();
    if (isDm(channel)) {
        const other = channel.participants.find((p) => p.membership_id !== myMembershipId) ?? channel.participants[0];
        if (channel.kind === "DIRECT" && other) return <PersonAvatar size="sm" name={other.name} src={other.profile_photo_url} presence={presenceOf(other.membership_id)} />;
        return <span className="grid size-5 place-items-center rounded-md bg-secondary text-[10px] font-medium text-muted-foreground">{channel.participants.length}</span>;
    }
    const Icon = channel.kind === "PRIVATE" ? Lock : Hash;
    return <Icon className="size-4 shrink-0 text-muted-foreground" />;
}

function ChannelRow({ channel, onNavigate }: { channel: MyChannel; onNavigate?: () => void }) {
    const unread = channel.unread_count > 0;
    const muted = !!channel.muted_until && new Date(channel.muted_until) > new Date();
    return (
        <NavLink
            to={Routes.messages.channel(channel.id)}
            onClick={onNavigate}
            className={({ isActive }) =>
                cn(
                    "flex h-7 items-center gap-2 rounded-md px-2 text-sm transition-colors",
                    isActive ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                    unread && !muted && "font-medium text-foreground",
                    muted && "opacity-60",
                )
            }
        >
            <ChannelIcon channel={channel} />
            <span className="min-w-0 flex-1 truncate">{channel.label}</span>
            {channel.is_encrypted && <LockKeyhole className="size-3 shrink-0 text-success" aria-label="End-to-end encrypted" />}
            {channel.mention_count > 0 ? (
                <span className="grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-destructive-foreground tabular">{channel.mention_count}</span>
            ) : unread && !muted ? (
                <span className="grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular">{channel.unread_count > 99 ? "99+" : channel.unread_count}</span>
            ) : null}
        </NavLink>
    );
}

/**
 * A colleague you have no direct message with yet. Clicking opens the DM (created once on the server, idempotent by
 * participants) and navigates to it, so every member is one click away without the "New message" dialog.
 * @api POST /messaging/dms · @perm messaging.messages.post
 */
function PersonRow({ member, onNavigate }: { member: DirectoryMember; onNavigate?: () => void }) {
    const navigate = useNavigate();
    const { presenceOf } = useMessaging();
    const openDm = useOpenDm();
    const open = () => {
        if (openDm.isPending) return;
        openDm.mutate({ membership_ids: [member.membership_id] }, { onSuccess: (c) => { onNavigate?.(); navigate(Routes.messages.channel(c.id)); } });
    };
    return (
        <button type="button" onClick={open} className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground">
            <PersonAvatar size="sm" name={member.name} src={member.profile_photo_url} presence={presenceOf(member.membership_id)} />
            <span className="min-w-0 flex-1 truncate">{member.name}</span>
            {openDm.isPending && <Loader2 className="size-3.5 animate-spin" aria-label="Opening" />}
        </button>
    );
}

function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
    const [open, setOpen] = useState(true);
    return (
        <div className="space-y-0.5">
            <div className="flex items-center justify-between pr-1">
                <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-1 rounded-md px-2 py-1 text-[13px] font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground" aria-expanded={open}>
                    <ChevronDown className={cn("size-3 transition-transform", !open && "-rotate-90")} /> {title}
                </button>
                {action}
            </div>
            {open && children}
        </div>
    );
}

/**
 * Channel list inside the Messages page (the shell's context panel keeps the app navigation).
 * @api GET /messaging/channels (unread_count / mention_count per channel, kept live by the realtime stream)
 */
export function ChannelSidebar({ onNewDm, onNavigate, className }: { onNewDm: () => void; onNavigate?: () => void; className?: string }) {
    const channels = useMyChannels();
    const { connected, directory, myMembershipId } = useMessaging();
    const { can } = usePermissions();
    const canMessage = can("messaging.messages.post");
    const adminLink = MESSAGING_ADMIN_LINKS.find((l) => l.anyOf.some((k) => can(k)));
    const e2ee = useE2EE();
    const canSchedule = can("messaging.messages.schedule");
    const scheduledCount = useScheduledMessages().data?.data.length ?? 0;
    const all = (channels.data?.data ?? []).filter((c) => c.status === "ACTIVE");
    const favorites = all.filter((c) => c.is_favorite);
    const rooms = all.filter((c) => !c.is_favorite && !isDm(c)).sort((a, b) => a.label.localeCompare(b.label));
    const dms = all.filter((c) => !c.is_favorite && isDm(c)).sort((a, b) => (b.last_message_at ?? "").localeCompare(a.last_message_at ?? ""));
    // Every colleague is listed under Direct messages: existing conversations first (latest activity), then everyone you
    // have not written to yet, alphabetically. Their DM is opened on click.
    const withDm = new Set(all.filter((c) => c.kind === "DIRECT").flatMap((c) => c.participants.map((p) => p.membership_id)));
    const people = directory.filter((m) => !m.is_me && m.membership_id !== myMembershipId && !withDm.has(m.membership_id)).sort((a, b) => a.name.localeCompare(b.name));

    const link = (to: string, label: string, Icon: typeof AtSign) => (
        <NavLink to={to} onClick={onNavigate} className={({ isActive }) => cn("flex h-8 items-center gap-2 rounded-md px-2 text-[13px]", isActive ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground")}>
            <Icon className="size-4" /> {label}
        </NavLink>
    );

    return (
        <aside className={cn("flex min-h-0 flex-col border-r border-border bg-card", className)} aria-label="Channels">
            <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
                <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    Messages
                    <span className={cn("size-1.5 rounded-full", connected ? "bg-success" : "bg-muted-foreground")} title={connected ? "Live" : "Reconnecting…"} />
                </span>
                <Button variant="outline" size="icon-sm" className="rounded-full" onClick={onNewDm} aria-label="New message"><SquarePen /></Button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2">
                <div className="space-y-0.5">
                    {link(Routes.messages.threads, "Threads", MessagesSquare)}
                    {link(Routes.messages.mentions, "Mentions", AtSign)}
                    {link(Routes.messages.saved, "Saved", Bookmark)}
                    {(canSchedule || scheduledCount > 0) && link(Routes.messages.scheduled, scheduledCount ? `Scheduled (${scheduledCount})` : "Scheduled", CalendarClock)}
                    {link(Routes.messages.search, "Search", Search)}
                    {link(Routes.messages.calls, "Huddles & calls", Headphones)}
                    {(e2ee.bundle || (e2ee.policy?.enabled && e2ee.canUse)) && link(Routes.messages.encryption, "Encryption", KeyRound)}
                    {adminLink && link(adminLink.to, "Admin", Shield)}
                </div>
                {channels.isPending ? (
                    <div className="space-y-0.5" aria-busy="true">
                        {["w-24", "w-32", "w-20", "w-28", "w-24", "w-32"].map((w, i) => (
                            <div key={i} className="flex h-8 items-center gap-2 px-2">
                                <Skeleton className="size-4 shrink-0 rounded-[4px]" />
                                <Skeleton className={cn("h-3.5", w)} />
                            </div>
                        ))}
                    </div>
                ) : channels.error ? (
                    <ErrorState error={channels.error} onRetry={() => channels.refetch()} />
                ) : (
                    <>
                        {favorites.length > 0 && (
                            <Group title="Favorites">{favorites.map((c) => <ChannelRow key={c.id} channel={c} onNavigate={onNavigate} />)}</Group>
                        )}
                        <Group title="Channels" action={<Can permission="messaging.channels.create"><Button variant="ghost" size="icon-sm" asChild aria-label="Create channel"><NavLink to={Routes.messages.create} onClick={onNavigate}><Plus /></NavLink></Button></Can>}>
                            {rooms.map((c) => <ChannelRow key={c.id} channel={c} onNavigate={onNavigate} />)}
                            <NavLink to={Routes.messages.browse} onClick={onNavigate} className="flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground hover:bg-accent/60 hover:text-foreground">
                                <Search className="size-4" /> Browse channels
                            </NavLink>
                        </Group>
                        <Group title="Direct messages" action={<Button variant="ghost" size="icon-sm" onClick={onNewDm} aria-label="New direct message"><Plus /></Button>}>
                            {dms.map((c) => <ChannelRow key={c.id} channel={c} onNavigate={onNavigate} />)}
                            {canMessage && people.map((m) => <PersonRow key={m.membership_id} member={m} onNavigate={onNavigate} />)}
                            {dms.length === 0 && (!canMessage || people.length === 0) && <p className="px-2 py-1 text-xs text-muted-foreground">No conversations yet.</p>}
                        </Group>
                    </>
                )}
            </div>
        </aside>
    );
}
