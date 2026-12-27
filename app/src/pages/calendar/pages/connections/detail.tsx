import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, Loader2, MoreHorizontal, RefreshCw, Star, Unplug } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { ErrorState, ListSkeleton } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import {
    useCalendarConnection, useCalendarConnections, useConnectCalendar, useDisconnectConnection, useSyncConnection, useUpdateConnection, useUpdateConnectionCalendar,
} from "@/features/calendar/hooks/use-calendar";
import type { CalendarConnection, ConnectionCalendar, SyncDirection, SyncRun } from "@/features/calendar/interfaces/calendar.interfaces";
import { CONNECTION_STATUS, DIRECTION_LABEL, ago, isSyncing } from "./connection.utils";

const RUN_STATUS: Record<SyncRun["status"], { label: string; variant: "success" | "warning" | "danger" | "info" }> = {
    RUNNING: { label: "Running", variant: "info" },
    SUCCEEDED: { label: "Done", variant: "success" },
    PARTIAL: { label: "Partly done", variant: "warning" },
    FAILED: { label: "Failed", variant: "danger" },
};

/**
 * /calendar/connections/:id — settings of one Google / Microsoft account (19 §7).
 * @perm calendar.sync.manage_own (my accounts) · calendar.sync.manage (organization accounts); others get 404
 * @api GET /calendar/connections/:id (calendars + last 10 runs) · PATCH /calendar/connections/:id {sync_enabled, sync_reminders, remove_deleted_reminders, push_sources} ·
 *      PATCH /calendar/connections/:id/calendars/:calendarId {sync_enabled, direction, is_default_target} · POST /calendar/connections/:id/sync · DELETE /calendar/connections/:id
 * @mcp calendar_connections_read · calendar_connections_update · calendar_connections_update_calendar · calendar_connections_sync · calendar_connections_disconnect
 * @audit calendar.connection.updated / synced / disconnected · calendar.connection_calendar.updated
 * @states loading · not found · syncing (polls) · error with Reconnect · paused (sync off)
 */
export default function CalendarConnectionDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const q = useCalendarConnection(id);
    const list = useCalendarConnections();
    const update = useUpdateConnection();
    const sync = useSyncConnection();
    const disconnect = useDisconnectConnection();
    const connect = useConnectCalendar();
    const [confirm, setConfirm] = useState(false);
    const c = q.data;

    if (q.isLoading) return <Page width="narrow"><ListSkeleton rows={6} /></Page>;
    if (q.error || !c) return <Page width="narrow"><ErrorState error={q.error} onRetry={() => q.refetch()} /></Page>;

    const st = CONNECTION_STATUS[c.status];
    const syncing = isSyncing(c);
    const personal = c.scope === "personal";
    const pushOptions = personal ? (list.data?.push_source_options ?? []) : [];
    const togglePush = (key: string) => update.mutate({ id: c.id, push_sources: c.push_sources.includes(key) ? c.push_sources.filter((k) => k !== key) : [...c.push_sources, key] });
    const reconnect = () => connect.mutate({ provider: c.provider, scope: c.scope }, { onSuccess: (r) => { disconnect.mutate(c.id); window.location.href = r.redirect_url; } });

    return (
        <Page width="narrow">
            <PageHeader
                back={{ to: "/calendar/connections", label: "Connected calendars" }}
                title={c.account_email ?? c.provider_label}
                documentTitle={`${c.provider_label} · Connected calendars`}
                meta={
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{c.provider_label}{personal ? "" : " · organization"}</span>
                        <Badge variant={st.variant}>{st.label}</Badge>
                        {syncing ? <span className="flex items-center gap-1"><Loader2 className="size-3 animate-spin" /> Syncing… the first sync can take a minute</span> : <span>last sync {ago(c.last_synced_at)}</span>}
                    </span>
                }
                actions={
                    <>
                        <label className="flex items-center gap-2 text-sm">
                            <Switch checked={c.sync_enabled} disabled={update.isPending || c.status !== "ACTIVE"} onCheckedChange={(v) => update.mutate({ id: c.id, sync_enabled: v })} aria-label="Sync" />
                            Sync
                        </label>
                        <Button variant="outline" size="sm" disabled={sync.isPending || syncing || c.status !== "ACTIVE" || !c.sync_enabled} onClick={() => sync.mutate(c.id)}>
                            <RefreshCw className={cn((sync.isPending || syncing) && "animate-spin")} /> Sync now
                        </Button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="More"><MoreHorizontal /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {c.status !== "ACTIVE" && <DropdownMenuItem onSelect={reconnect}><RefreshCw /> Reconnect</DropdownMenuItem>}
                                <DropdownMenuItem className="text-destructive" onSelect={() => setConfirm(true)}><Unplug /> Disconnect</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </>
                }
            />

            {(c.last_error || c.status === "ERROR") && (
                <div className="mb-6 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <span className="min-w-0 flex-1">{c.last_error ?? "The provider refused access."}</span>
                    {c.status === "ERROR" && <Button size="sm" variant="outline" onClick={reconnect}>Reconnect</Button>}
                </div>
            )}

            <div className="space-y-8">
                <Section title="Calendars" description={personal ? "Turn sync on per calendar and choose the direction. The starred calendar is your default: it also gets your reminders, calls, follow-ups and events from other calendars." : "Each synced calendar becomes an organization calendar in the app."}>
                    {c.calendars.length ? (
                        <div className="divide-y divide-border rounded-xl border border-border bg-card px-4">{c.calendars.map((cc) => <CalendarRowItem key={cc.id} c={c} cc={cc} />)}</div>
                    ) : (
                        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{c.status === "ACTIVE" ? "No calendars found yet. Sync now to look again." : "Calendars appear after you sign in."}</p>
                    )}
                </Section>

                <Section title="What syncs">
                    <div className="divide-y divide-border rounded-xl border border-border bg-card">
                        <label className="flex items-start gap-3 px-4 py-3">
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-medium text-foreground">Event reminders</span>
                                <span className="block text-xs text-muted-foreground">Reminders travel with events both ways.</span>
                            </span>
                            <Switch checked={c.sync_reminders} disabled={update.isPending} onCheckedChange={(v) => update.mutate({ id: c.id, sync_reminders: v })} aria-label="Sync event reminders" />
                        </label>
                    </div>
                </Section>

                {pushOptions.length > 0 && (
                    <Section title="Also send to my default calendar" description="If you move one of these in your provider calendar, it moves in the app too.">
                        <div className="divide-y divide-border rounded-xl border border-border bg-card">
                            {pushOptions.map((o) => (
                                <label key={o.key} className="flex cursor-pointer items-center gap-3 px-4 py-3">
                                    <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{o.label}</span>
                                    <Switch checked={c.push_sources.includes(o.key)} disabled={update.isPending} onCheckedChange={() => togglePush(o.key)} aria-label={o.label} />
                                </label>
                            ))}
                            <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-medium text-foreground">Remove deleted reminders from my calendar</span>
                                    <span className="block text-xs text-muted-foreground">When you delete or cancel a reminder, follow-up or call in the app, its copy is removed from your provider calendar too. Turn off to keep the copy there.</span>
                                </span>
                                <Switch checked={c.remove_deleted_reminders} disabled={update.isPending} onCheckedChange={(v) => update.mutate({ id: c.id, remove_deleted_reminders: v })} aria-label="Remove deleted reminders from my calendar" />
                            </label>
                        </div>
                    </Section>
                )}

                <Section title="Recent syncs">
                    {c.runs?.length ? (
                        <div className="divide-y divide-border rounded-xl border border-border bg-card">
                            {c.runs.map((r) => (
                                <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2 text-sm">
                                    <span className="w-40 shrink-0 text-muted-foreground">{formatDateTime(r.started_at)}</span>
                                    <Badge variant={RUN_STATUS[r.status].variant}>{RUN_STATUS[r.status].label}</Badge>
                                    <span className="tabular text-xs text-muted-foreground">
                                        {r.events_pulled} received · {r.events_pushed} sent · {r.events_deleted} removed{r.conflicts > 0 && ` · ${r.conflicts} changed on both sides (newer kept)`}
                                    </span>
                                    {r.error && <span className="w-full truncate text-xs text-destructive" title={r.error}>{r.error}</span>}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">No sync yet.</p>
                    )}
                </Section>
            </div>

            <ConfirmationDialog
                isOpen={confirm}
                onClose={() => setConfirm(false)}
                title={`Disconnect ${c.account_email ?? c.provider_label}?`}
                description="Copies the app sent to this account are removed from it, and events received from it are removed from the app. Your app events stay."
                confirmText="Disconnect"
                variant="destructive"
                onConfirm={() => disconnect.mutate(c.id, { onSuccess: () => { setConfirm(false); navigate("/calendar/connections", { replace: true }); } })}
                isLoading={disconnect.isPending}
            />
        </Page>
    );
}

function CalendarRowItem({ c, cc }: { c: CalendarConnection; cc: ConnectionCalendar }) {
    const update = useUpdateConnectionCalendar();
    const save = (body: Parameters<ReturnType<typeof useUpdateConnectionCalendar>["mutate"]>[0]) => update.mutate(body);
    return (
        <div className="flex flex-wrap items-center gap-3 py-2.5">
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
