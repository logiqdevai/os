import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, CalendarCheck, ChevronRight, Loader2, Plus } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { getApiErrorMessage } from "@/lib/api-error";
import { useCalendarConnections, useCompleteConnection, useConnectCalendar, isSyncing } from "@/features/calendar/hooks/use-calendar";
import type { CalendarConnection, CalendarProviderKey } from "@/features/calendar/interfaces/calendar.interfaces";
import { CalendarConnectionStatusOptions } from "@/config/constants/dropdowns/calendar/calendar.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { CONNECTION_STATUS_VARIANT, ago } from "./connection.utils";
import { CalendarProviderOptions } from "@/config/constants/dropdowns/calendar/calendar-provider.options";
import { Routes } from "@/routes/routes";

/**
 * /calendar/connections — Google Calendar / Microsoft 365 accounts (19 §7), through Composio. Basic info per account; the
 * settings (calendars, direction, default calendar, reminders, items sent, runs, disconnect) are on /calendar/connections/:id.
 * @perm calendar.sync.manage_own (my accounts) · calendar.sync.manage (organization accounts, shared calendars)
 * @api GET /calendar/connections · POST /calendar/connections {provider, scope} → redirect_url · POST /calendar/connections/:id/complete (back from sign-in)
 * @mcp calendar_connections_read · calendar_connections_connect
 * @audit calendar.connection.started / connected
 * @states not configured (no Composio key) · empty · finishing connection · syncing (first sync in the background) · error
 */
export default function CalendarConnectionsPage() {
    const [sp, setSp] = useSearchParams();
    const navigate = useNavigate();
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
        const clearParams = () => setSp((p) => { const n = new URLSearchParams(p); n.delete("connection"); n.delete("status"); n.delete("connectedAccountId"); n.delete("appName"); return n; }, { replace: true });
        complete.mutate(returned, {
            // Connected: open its settings page, where the first sync shows as it runs.
            onSuccess: (c) => (c.pending ? clearParams() : navigate(Routes.calendar.connection(c.id), { replace: true })),
            onError: (err) => { setCompleteError(getApiErrorMessage(err)); clearParams(); },
        });
    }, [returned, complete, setSp, navigate]);

    const start = (provider: CalendarProviderKey, scope: "personal" | "organization") =>
        connect.mutate({ provider, scope }, { onSuccess: (r) => { window.location.href = r.redirect_url; } });

    const data = list.data;
    const personal = data?.data.filter((c) => c.scope === "personal") ?? [];
    const org = data?.data.filter((c) => c.scope === "organization") ?? [];

    return (
        <Page width="narrow">
            <PageHeader title="Connected calendars" description="Sync your events and reminders with Google Calendar or Microsoft 365. Changes on either side show up on the other." documentTitle="Connected calendars" />
            {complete.isPending && (
                <Alert className="mb-4"><Loader2 className="animate-spin" /><AlertTitle>Finishing the connection…</AlertTitle><AlertDescription>Confirming your account with the provider.</AlertDescription></Alert>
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
                                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">{personal.map((c) => <ConnectionRow key={c.id} c={c} />)}</div>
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
                                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">{org.map((c) => <ConnectionRow key={c.id} c={c} />)}</div>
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
                {CalendarProviderOptions.map((p) => <DropdownMenuItem key={p.id} onSelect={() => onPick(p.id)}>{p.label}</DropdownMenuItem>)}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** One account: provider, status, email, sync state and how many calendars sync. Opens the settings page. */
function ConnectionRow({ c }: { c: CalendarConnection }) {
    const synced = c.calendars.filter((x) => x.sync_enabled).length;
    return (
        <Link to={Routes.calendar.connection(c.id)} className="flex items-center gap-3 px-4 py-3 hover:bg-accent/60">
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{c.provider_label}</span>
                    <Badge variant={CONNECTION_STATUS_VARIANT[c.status]}>{getDropdownOptionLabel(CalendarConnectionStatusOptions, c.status)}</Badge>
                    {!c.sync_enabled && c.status === "ACTIVE" && <Badge variant="secondary">Sync off</Badge>}
                </div>
                <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                    {c.account_email ?? "Account not confirmed yet"}
                    {c.status === "ACTIVE" && <> · {synced} of {c.calendars.length} calendars synced</>}
                    {" · "}
                    {isSyncing(c) ? <><Loader2 className="size-3 animate-spin" /> Syncing…</> : <>last sync {ago(c.last_synced_at)}</>}
                </p>
                {c.status === "ERROR" && <p className="flex items-center gap-1 pt-0.5 text-xs text-destructive"><AlertTriangle className="size-3" /> {c.last_error ?? "Reconnect the account."}</p>}
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
    );
}
