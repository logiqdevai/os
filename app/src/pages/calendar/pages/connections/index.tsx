import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { formatDistanceToNow, parseISO } from "date-fns";
import { AlertTriangle, CalendarCheck, Loader2, MoreHorizontal, Plus, RefreshCw, Star, Unplug } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/api-error";
import {
    useCalendarConnections, useCompleteConnection, useConnectCalendar, useDisconnectConnection, useSyncConnection, useUpdateConnection, useUpdateConnectionCalendar,
} from "@/features/calendar/hooks/use-calendar";
import type { CalendarConnection, CalendarProviderKey, ConnectionCalendar, SyncDirection } from "@/features/calendar/interfaces/calendar.interfaces";

const DIRECTION_LABEL: Record<SyncDirection, string> = { TWO_WAY: "Two-way", PULL_ONLY: "Show in the app only", PUSH_ONLY: "Send from the app only" };
const PROVIDERS: { id: CalendarProviderKey; label: string }[] = [
    { id: "GOOGLE", label: "Google Calendar" },
    { id: "MICROSOFT", label: "Microsoft 365 / Outlook" },
];
const STATUS: Record<CalendarConnection["status"], { label: string; variant: "success" | "warning" | "danger" | "secondary" }> = {
    ACTIVE: { label: "Connected", variant: "success" },
    PENDING_AUTH: { label: "Waiting for sign-in", variant: "warning" },
    PAUSED: { label: "Paused", variant: "secondary" },
    ERROR: { label: "Needs attention", variant: "danger" },
    DISCONNECTED: { label: "Disconnected", variant: "secondary" },
};
const ago = (d: string | null) => (d ? formatDistanceToNow(parseISO(d), { addSuffix: true }) : "never");

/**
 * /calendar/connections — Google Calendar / Microsoft 365 sync (19 §7), through Composio.
 * @perm calendar.sync.manage_own (my accounts) · calendar.sync.manage (organization accounts, shared calendars)
 * @api GET /calendar/connections · POST /calendar/connections {provider, scope} → redirect_url · POST /:id/complete (back from sign-in)
 *      PATCH /:id {sync_enabled, sync_reminders, push_sources} · PATCH /:id/calendars/:calendarId {sync_enabled, direction, free_busy_only, is_default_target}
 *      POST /:id/sync · DELETE /:id
 * @mcp calendar_connections_read · _connect · _update · _update_calendar · _sync · _disconnect
 * @audit calendar.connection.started / connected / updated / synced / disconnected · calendar.connection_calendar.updated · calendar.sync_overwritten
 * @states not configured (no Composio key) · empty · waiting for sign-in · syncing · error (reconnect)
 */
export default function CalendarConnectionsPage() {
    const [sp, setSp] = useSearchParams();
    const list = useCalendarConnections();
    const connect = useConnectCalendar();
    const complete = useCompleteConnection();
    const [completeError, setCompleteError] = useState<string | null>(null);
    const returned = sp.get("connection");
    const handled = useRef<string | null>(null);

    // Back from the provider's sign-in page: finish the connection (first sync runs on the server).
    useEffect(() => {
        if (!returned || handled.current === returned) return;
        handled.current = returned;
        setCompleteError(null);
        complete.mutate(returned, {
            onError: (err) => setCompleteError(getApiErrorMessage(err)),
            onSettled: () => setSp((p) => { const n = new URLSearchParams(p); n.delete("connection"); n.delete("status"); n.delete("connectedAccountId"); n.delete("appName"); return n; }, { replace: true }),
        });
    }, [returned, complete, setSp]);

    const start = (provider: CalendarProviderKey, scope: "personal" | "organization") =>
        connect.mutate({ provider, scope }, { onSuccess: (r) => { window.location.href = r.redirect_url; } });

    const data = list.data;
    const personal = data?.data.filter((c) => c.scope === "personal") ?? [];
    const org = data?.data.filter((c) => c.scope === "organization") ?? [];

    return (
        <Page width="narrow">
            <PageHeader title="Connected calendars" description="Sync your events and reminders with Google Calendar or Microsoft 365. Changes on either side show up on the other." documentTitle="Connected calendars" />
            {complete.isPending && (
                <Alert className="mb-4"><Loader2 className="animate-spin" /><AlertTitle>Finishing the connection…</AlertTitle><AlertDescription>Finding your calendars and running the first sync. This can take a minute.</AlertDescription></Alert>
            )}
            {completeError && (
                <Alert variant="destructive" className="mb-4"><AlertTriangle /><AlertTitle>The calendar was not connected</AlertTitle><AlertDescription>{completeError}</AlertDescription></Alert>
            )}
            {list.isLoading ? (
                <ListSkeleton rows={4} />
            ) : list.error ? (
                <ErrorState error={list.error} onRetry={() => list.refetch()} />
            ) : !data?.configured ? (
                <EmptyState icon={CalendarCheck} title="Calendar sync is not set up" description="An administrator needs to add the Composio API key to the server before calendars can be connected." />
            ) : (
                <div className="space-y-8">
                    {data.can_manage_own && (
                        <Section
                            title="My calendars"
                            description="Your own Google or Microsoft accounts. You can connect more than one."
                            actions={<ConnectMenu busy={connect.isPending} onPick={(p) => start(p, "personal")} />}
                        >
                            {personal.length ? (
                                <div className="space-y-4">{personal.map((c) => <ConnectionCard key={c.id} c={c} pushOptions={data.push_source_options} />)}</div>
                            ) : (
                                <EmptyState icon={CalendarCheck} title="No calendar connected" description="Connect Google Calendar or Microsoft 365 to see your events in one place and stay busy on both." action={<ConnectMenu busy={connect.isPending} onPick={(p) => start(p, "personal")} primary />} />
                            )}
                        </Section>
                    )}
                    {data.can_manage_organization && (
                        <Section
                            title="Organization calendars"
                            description="Shared accounts (for example a team or rooms calendar) synced into organization calendars. Only people with calendar.sync.manage see this."
                            actions={<ConnectMenu busy={connect.isPending} onPick={(p) => start(p, "organization")} />}
                        >
                            {org.length ? (
                                <div className="space-y-4">{org.map((c) => <ConnectionCard key={c.id} c={c} pushOptions={[]} />)}</div>
                            ) : (
                                <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No organization account connected.</p>
                            )}
                        </Section>
                    )}
                </div>
            )}
        </Page>
    );
}

function ConnectMenu({ onPick, busy, primary }: { onPick: (p: CalendarProviderKey) => void; busy: boolean; primary?: boolean }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button size="sm" variant={primary ? "default" : "outline"} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} Connect calendar</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                {PROVIDERS.map((p) => <DropdownMenuItem key={p.id} onSelect={() => onPick(p.id)}>{p.label}</DropdownMenuItem>)}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function ConnectionCard({ c, pushOptions }: { c: CalendarConnection; pushOptions: { key: string; label: string }[] }) {
    const update = useUpdateConnection();
    const sync = useSyncConnection();
    const disconnect = useDisconnectConnection();
    const connect = useConnectCalendar();
    const [confirm, setConfirm] = useState(false);
    const st = STATUS[c.status];
    const personal = c.scope === "personal";
    const togglePush = (key: string) => update.mutate({ id: c.id, push_sources: c.push_sources.includes(key) ? c.push_sources.filter((k) => k !== key) : [...c.push_sources, key] });
    const reconnect = () => connect.mutate({ provider: c.provider, scope: c.scope }, { onSuccess: (r) => { disconnect.mutate(c.id); window.location.href = r.redirect_url; } });

    return (
        <div className="rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">{c.provider_label}</span>
                        <Badge variant={st.variant}>{st.label}</Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{c.account_email ?? "Account not confirmed yet"} · last sync {ago(c.last_synced_at)}</p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                    <Switch checked={c.sync_enabled} disabled={update.isPending || c.status !== "ACTIVE"} onCheckedChange={(v) => update.mutate({ id: c.id, sync_enabled: v })} aria-label="Sync" />
                    Sync
                </label>
                <Button variant="outline" size="sm" disabled={sync.isPending || c.status !== "ACTIVE" || !c.sync_enabled} onClick={() => sync.mutate(c.id)}>
                    <RefreshCw className={cn(sync.isPending && "animate-spin")} /> Sync now
                </Button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="More"><MoreHorizontal /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        {c.status !== "ACTIVE" && <DropdownMenuItem onSelect={reconnect}><RefreshCw /> Reconnect</DropdownMenuItem>}
                        <DropdownMenuItem className="text-destructive" onSelect={() => setConfirm(true)}><Unplug /> Disconnect</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {(c.last_error || c.status === "ERROR") && (
                <div className="flex items-start gap-2 border-b border-border bg-destructive/5 px-4 py-2 text-sm text-destructive">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <span className="min-w-0 flex-1">{c.last_error ?? "The provider refused access."}</span>
                    {c.status === "ERROR" && <Button size="sm" variant="outline" onClick={reconnect}>Reconnect</Button>}
                </div>
            )}

            <div className="space-y-4 px-4 py-3">
                <div>
                    <h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Calendars</h4>
                    {c.calendars.length ? (
                        <div className="divide-y divide-border">{c.calendars.map((cc) => <CalendarRowItem key={cc.id} c={c} cc={cc} />)}</div>
                    ) : (
                        <p className="py-2 text-sm text-muted-foreground">{c.status === "ACTIVE" ? "No calendars found yet. Sync now to look again." : "Calendars appear after you sign in."}</p>
                    )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <label className="flex items-start gap-3">
                        <Switch className="mt-0.5" checked={c.sync_reminders} disabled={update.isPending} onCheckedChange={(v) => update.mutate({ id: c.id, sync_reminders: v })} aria-label="Sync event reminders" />
                        <span>
                            <span className="block text-sm font-medium text-foreground">Event reminders</span>
                            <span className="block text-xs text-muted-foreground">Reminders travel with events both ways.</span>
                        </span>
                    </label>
                    {personal && pushOptions.length > 0 && (
                        <div>
                            <span className="block text-sm font-medium text-foreground">Also send to my default calendar</span>
                            <span className="mb-1 block text-xs text-muted-foreground">The calendar marked with a star.</span>
                            {pushOptions.map((o) => (
                                <label key={o.key} className="flex cursor-pointer items-center gap-2 py-0.5 text-[13px]">
                                    <Checkbox checked={c.push_sources.includes(o.key)} disabled={update.isPending} onCheckedChange={() => togglePush(o.key)} aria-label={o.label} />
                                    {o.label}
                                </label>
                            ))}
                        </div>
                    )}
                </div>

                {c.last_run && (
                    <p className="text-xs text-muted-foreground">
                        Last run {ago(c.last_run.started_at)}: {c.last_run.events_pulled} received · {c.last_run.events_pushed} sent · {c.last_run.events_deleted} removed
                        {c.last_run.conflicts > 0 && ` · ${c.last_run.conflicts} changed on both sides (newer kept)`}
                    </p>
                )}
            </div>

            <ConfirmationDialog
                isOpen={confirm}
                onClose={() => setConfirm(false)}
                title={`Disconnect ${c.account_email ?? c.provider_label}?`}
                description="Copies the app sent to this account are removed from it, and events received from it are removed from the app. Your app events stay."
                confirmText="Disconnect"
                variant="destructive"
                onConfirm={() => disconnect.mutate(c.id, { onSuccess: () => setConfirm(false) })}
                isLoading={disconnect.isPending}
            />
        </div>
    );
}

function CalendarRowItem({ c, cc }: { c: CalendarConnection; cc: ConnectionCalendar }) {
    const update = useUpdateConnectionCalendar();
    const save = (body: Parameters<ReturnType<typeof useUpdateConnectionCalendar>["mutate"]>[0]) => update.mutate(body);
    return (
        <div className="flex flex-wrap items-center gap-3 py-2">
            <Switch checked={cc.sync_enabled} disabled={update.isPending} onCheckedChange={(v) => save({ id: c.id, calendarId: cc.id, sync_enabled: v })} aria-label={`Sync ${cc.name}`} />
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm text-foreground">
                    <span className="truncate">{cc.name}</span>
                    {cc.is_primary && <Badge variant="secondary">Primary</Badge>}
                    {!cc.writable && <Badge variant="secondary">Read only</Badge>}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                    {cc.sync_enabled ? (cc.calendar ? `In the app: ${cc.calendar.name}` : "Linking…") : "Not synced"}
                    {cc.last_error && <span className="text-destructive"> · {cc.last_error}</span>}
                </p>
            </div>
            {cc.sync_enabled && (
                <>
                    <Select value={cc.direction} onValueChange={(v) => save({ id: c.id, calendarId: cc.id, direction: v as SyncDirection })} disabled={update.isPending}>
                        <SelectTrigger className="h-8 w-[190px] text-xs" aria-label="Direction"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            {(Object.keys(DIRECTION_LABEL) as SyncDirection[]).filter((d) => cc.writable || d === "PULL_ONLY").map((d) => <SelectItem key={d} value={d}>{DIRECTION_LABEL[d]}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    {c.scope === "personal" && cc.direction !== "PULL_ONLY" && (
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={cc.is_default_target ? "Default calendar" : "Make default calendar"}
                            title={cc.is_default_target ? "Default calendar: gets your reminders, calls, follow-ups and events from other calendars" : "Make this my default calendar"}
                            disabled={update.isPending || cc.is_default_target}
                            onClick={() => save({ id: c.id, calendarId: cc.id, is_default_target: true })}
                        >
                            <Star className={cn(cc.is_default_target ? "fill-warning text-warning" : "text-muted-foreground")} />
                        </Button>
                    )}
                </>
            )}
        </div>
    );
}
