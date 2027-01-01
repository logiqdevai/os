import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { Building2, Check, ExternalLink, LogOut, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/states";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useLogout, useSession } from "@/features/session/hooks/use-session";
import { useApproveMcpAuthorization, useDenyMcpAuthorization, useMcpAuthorizationRequest } from "@/features/session/mcp-oauth/hooks/use-mcp-oauth";
import { isLoggedIn, useAuthStore } from "@/stores/auth";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { getApiErrorMessage } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";

/**
 * MCP OAuth consent — /oauth/authorize?request=<id> (outside the shell). An MCP client started the OAuth flow at the
 * API's /authorize; the API parked the request and sent the browser here. The signed-in person picks one or more
 * organizations the client may act in (and the default one, where tool calls that name no organization run) and
 * approves (or denies); the browser then goes back to the client with a one-time code. Tool calls later run with this
 * person's own permissions in the organization each call runs in, so an AI can combine figures across organizations.
 * @api GET /mcp-oauth/requests/:id · POST /mcp-oauth/requests/:id/approve { organization_ids, default_organization_id } · POST /mcp-oauth/requests/:id/deny
 * @audit mcp_connection.created
 */
export default function McpAuthorizePage() {
    usePageMetadata({ title: "Connect an MCP client" });
    const auth = useAuthStore();
    const location = useLocation();
    const [params] = useSearchParams();
    const requestId = params.get("request");
    const session = useSession();
    const logout = useLogout();
    const request = useMcpAuthorizationRequest(isLoggedIn(auth) ? requestId : null);
    const approve = useApproveMcpAuthorization();
    const deny = useDenyMcpAuthorization();
    const [selected, setSelected] = useState<string[] | null>(null);
    const [defaultId, setDefaultId] = useState<string>("");
    const [leaving, setLeaving] = useState<"approved" | "denied" | null>(null);

    // Start with the active organization (else the first one) picked and as the default.
    useEffect(() => {
        if (selected || !request.data) return;
        const active = session.data?.active_organization?.id;
        const orgs = request.data.organizations;
        const first = orgs.find((o) => o.id === active)?.id ?? orgs[0]?.id;
        setSelected(first ? [first] : []);
        setDefaultId(first ?? "");
    }, [request.data, session.data, selected]);

    const picked = selected ?? [];
    const toggle = (id: string, on: boolean) => {
        const next = on ? [...picked, id] : picked.filter((x) => x !== id);
        setSelected(next);
        // The default is always one of the picked organizations.
        if (!next.includes(defaultId)) setDefaultId(next[0] ?? "");
        else if (!defaultId && next.length) setDefaultId(next[0]);
    };

    if (!isLoggedIn(auth)) return <Navigate to={`${Routes.auth.signIn}?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;

    const go = (url: string, kind: "approved" | "denied") => {
        setLeaving(kind);
        window.location.assign(url);
    };
    const busy = approve.isPending || deny.isPending || !!leaving;
    const data = request.data;

    let body: ReactNode;
    if (!requestId) body = <EmptyState icon={Sparkles} title="Nothing to authorize" description="Start the connection from your MCP client; it opens this page for you." />;
    else if (request.isPending || session.isPending) body = <PageSkeleton />;
    else if (request.error) body = <EmptyState icon={Sparkles} title="This request is no longer valid" description={getApiErrorMessage(request.error, "Start the connection again from your MCP client.")} />;
    else if (session.error || !data) body = <ErrorState error={session.error} onRetry={() => session.refetch()} />;
    else if (leaving) body = (
        <EmptyState icon={leaving === "approved" ? Check : ShieldCheck} title={leaving === "approved" ? "Connected" : "Access denied"} description={`Returning to ${data.client.name}… You can close this tab if it does not continue.`} />
    );
    else if (!data.organizations.length) body = <EmptyState icon={Building2} title="No organization to connect" description="You are not an active member of any organization." />;
    else body = (
        <div className="space-y-5">
            <div className="flex items-start gap-3">
                <div className="grid size-11 flex-none place-items-center rounded-xl border border-border bg-secondary">
                    {data.client.logo_uri ? <img src={data.client.logo_uri} alt="" className="size-7 rounded" /> : <Sparkles className="size-5 text-muted-foreground" />}
                </div>
                <div className="min-w-0">
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">
                        <span className="break-words">{data.client.name}</span> wants to use Logiqdev OS
                    </h1>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                        Signed in as {session.data?.user.email}. After you allow it, you are sent back to <span className="font-medium text-foreground">{data.redirect_host}</span>.
                        {data.client.uri && <> <a href={data.client.uri} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-foreground underline-offset-2 hover:underline">About the client <ExternalLink className="size-3" /></a></>}
                    </p>
                </div>
            </div>

            <div className="space-y-2">
                <div>
                    <Label>Organizations</Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">Pick one or more. With several, the client can work in each of them and combine their data, for example analytics across all your organizations.</p>
                </div>
                <div className="space-y-2" role="group" aria-label="Organizations">
                    {data.organizations.map((o) => {
                        const on = picked.includes(o.id);
                        return (
                            <div key={o.id} className={cn("flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 transition-colors hover:border-border-strong", on && "border-primary")}>
                                <Label htmlFor={`org-${o.id}`} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-0.5 font-normal">
                                    <Checkbox id={`org-${o.id}`} checked={on} onCheckedChange={(v) => toggle(o.id, v === true)} />
                                    <span className="grid size-7 flex-none place-items-center rounded-md bg-secondary text-xs font-semibold text-foreground">{o.name.slice(0, 1).toUpperCase()}</span>
                                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-foreground">{o.name}</span>
                                </Label>
                                {o.already_connected && <Badge variant="neutral">Connected</Badge>}
                                {on && picked.length > 1 && (defaultId === o.id
                                    ? <Badge variant="info">Default</Badge>
                                    : <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setDefaultId(o.id)}>Make default</Button>)}
                            </div>
                        );
                    })}
                </div>
                {picked.length > 1 && <p className="text-xs text-muted-foreground">The client works in the default organization unless it names another one.</p>}
            </div>

            <div className="rounded-lg border border-border bg-card p-3.5 text-[13px]">
                <div className="mb-2 font-medium text-foreground">It will be able to</div>
                <ul className="space-y-1.5 text-muted-foreground">
                    <li className="flex gap-2"><Check className="mt-0.5 size-3.5 flex-none text-success" />Use Logiqdev tools as you, with exactly your permissions in {picked.length > 1 ? "each organization you picked" : "this organization"}.</li>
                    <li className="flex gap-2"><Check className="mt-0.5 size-3.5 flex-none text-success" />Read and change only what you can read and change yourself. Every call is logged.</li>
                    <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-3.5 flex-none text-muted-foreground" />You can disconnect it at any time in Settings → MCP clients.</li>
                </ul>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="ghost" disabled={busy} loading={deny.isPending} onClick={() => requestId && deny.mutate(requestId, { onSuccess: (r) => go(r.redirect_url, "denied") })}>Deny</Button>
                <Button disabled={busy || !picked.length} loading={approve.isPending} onClick={() => requestId && approve.mutate({ id: requestId, organization_ids: picked, default_organization_id: defaultId || picked[0] }, { onSuccess: (r) => go(r.redirect_url, "approved") })}>Allow access</Button>
            </div>
        </div>
    );

    return (
        <TooltipProvider>
            <div className="flex min-h-dvh flex-col bg-background">
                <div className="flex items-center justify-between gap-2 px-4 py-4 md:px-8">
                    <div className="flex items-center gap-2">
                        <div className="grid size-8 place-items-center rounded-lg bg-primary text-[13px] font-semibold text-primary-foreground">L</div>
                        <span className="text-[15px] font-semibold text-foreground">Logiqdev OS</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <ThemeToggle />
                        <Button variant="ghost" size="sm" loading={logout.isPending} onClick={() => logout.mutate()}><LogOut /> Sign out</Button>
                    </div>
                </div>
                <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 md:pt-12">
                    <div className="w-full max-w-[480px]">{body}</div>
                </main>
            </div>
        </TooltipProvider>
    );
}
