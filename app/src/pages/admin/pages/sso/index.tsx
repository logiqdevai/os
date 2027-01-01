import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Info, KeySquare, MoreHorizontal, Pencil, Plus, Trash2, XCircle, FlaskConical } from "lucide-react";
import { Page, PageHeader, KeyValueList } from "@/components/ui/page";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useDeleteGroupMapping, useDeleteSsoConfiguration, useSsoConfigurations, useStartSsoTest, useUpdateSsoSettings } from "@/features/admin/sso/hooks/use-sso";
import type { SsoConfiguration, SsoGroupMapping, SsoTestResult } from "@/features/admin/sso/interfaces/sso.interfaces";
import { SsoProtocolFormOptions, SsoReadinessOptions, type SsoReadiness } from "@/config/constants/dropdowns/admin/sso-form.options";
import { formatDateTime } from "@/lib/format";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/admin/module-key.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { CopyField } from "@/components/ui/copy-field";
import { ProviderDialog } from "./components/provider-dialog";
import { MappingDialog } from "./components/mapping-dialog";
import { ScimSection } from "./components/scim-section";
import { Routes } from "@/routes/routes";

/**
 * Single sign-on — /admin/sso   (mockup 01-admin `sso`, spec §68–71)
 * @perm VIEW + every action organizations.sso.manage (domains live on /admin/domains with organizations.domains.manage)
 * @api GET/POST /sso-configurations · PATCH/DELETE /sso-configurations/:id · POST/PATCH/DELETE /sso-configurations/:id/group-mappings[/:mappingId]
 * @api POST /sso-configurations/:id/test → { url } (the browser opens it; the API returns to ?sso_test=<id>)
 * @api POST /sso-configurations/:id/scim-tokens · POST …/scim-tokens/:tokenId/rotate · DELETE …/scim-tokens/:tokenId (SCIM, §68)
 * @states loading · not configured (empty) · error · no-access · incomplete · configured not tested · tested (off) · enabled.
 *         Enabling needs a successful test sign-in; editing IdP settings clears the test. Sign-in endpoints: /auth/sso/*.
 */
export default function SsoPage() {
    const providers = useSsoConfigurations();
    const [params, setParams] = useSearchParams();
    // Back from a test sign-in: highlight that provider's result once, then drop the parameter.
    const [testedId] = useState(() => params.get("sso_test"));
    useEffect(() => {
        if (!params.get("sso_test")) return;
        params.delete("sso_test");
        setParams(params, { replace: true });
    }, [params, setParams]);
    const [providerDialog, setProviderDialog] = useState<{ open: boolean; provider: SsoConfiguration | null }>({ open: false, provider: null });
    const [deleting, setDeleting] = useState<SsoConfiguration | null>(null);
    const remove = useDeleteSsoConfiguration();

    if (providers.isPending) return <PageSkeleton />;

    const list = providers.data?.data ?? [];
    return (
        <Page width="wide">
            <PageHeader
                title="Single sign-on"
                description="Identity provider settings and group mappings. Verify a domain first on the Domains page."
                actions={<Button onClick={() => setProviderDialog({ open: true, provider: null })}><Plus /> Add provider</Button>}
            />
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-info-soft p-3 text-[13px] text-info">
                <Info className="mt-0.5 size-4 flex-none" />
                <span>
                    Members sign in with SSO when their email is on a <Link className="underline" to={Routes.admin.domains}>verified domain</Link> and the provider is enabled. Run a test sign-in before enabling. To block password sign-in, turn on <strong>Require SSO</strong> in <Link className="underline" to={Routes.admin.security}>Sign-in &amp; security</Link>.
                </span>
            </div>
            {providers.error ? (
                <ErrorState error={providers.error} onRetry={() => providers.refetch()} />
            ) : list.length === 0 ? (
                <div className="rounded-lg border border-border bg-card">
                    <EmptyState icon={KeySquare} title="No identity provider yet" description="Add your SAML or OpenID Connect provider to prepare single sign-on." action={<Button size="sm" onClick={() => setProviderDialog({ open: true, provider: null })}><Plus /> Add provider</Button>} />
                </div>
            ) : (
                <div className="space-y-6">
                    {list.map((p) => (
                        <ProviderCard key={p.id} provider={p} justTested={p.id === testedId} onEdit={() => setProviderDialog({ open: true, provider: p })} onDelete={() => setDeleting(p)} />
                    ))}
                </div>
            )}
            <ProviderDialog open={providerDialog.open} provider={providerDialog.provider} onOpenChange={(open) => setProviderDialog((s) => ({ ...s, open }))} />
            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Delete ${deleting?.name}?`}
                description="The provider settings, the encrypted secret and all group mappings are removed."
                confirmText="Delete"
                variant="destructive"
                onConfirm={() => { if (deleting) remove.mutate(deleting.id); setDeleting(null); }}
            />
        </Page>
    );
}

const readinessOf = (p: SsoConfiguration): SsoReadiness => (p.enabled ? "enabled" : p.status === "incomplete" ? "incomplete" : p.tested ? "tested" : "untested");
const READINESS_VARIANT = { enabled: "success", tested: "info", untested: "warning", incomplete: "danger" } as const;

function ProviderCard({ provider: p, justTested, onEdit, onDelete }: { provider: SsoConfiguration; justTested: boolean; onEdit: () => void; onDelete: () => void }) {
    const settings = useUpdateSsoSettings();
    const test = useStartSsoTest();
    const removeMapping = useDeleteGroupMapping();
    const readiness = readinessOf(p);
    const sp = p.service_provider;
    const spFields =
        p.protocol === "SAML"
            ? [
                { label: "Service provider entity ID (audience)", value: sp.entity_id },
                { label: "ACS URL (reply URL, HTTP-POST)", value: sp.acs_url },
                { label: "Service provider metadata URL", value: sp.metadata_url },
                { label: "Single logout URL (SLO, HTTP-Redirect or POST)", value: sp.slo_url },
                { label: "Service provider signing certificate (for signed requests)", value: sp.certificate },
            ]
            : [
                { label: "Redirect URI (sign-in redirect)", value: sp.redirect_uri },
                { label: "Post-logout redirect URI (sign-out redirect)", value: sp.post_logout_redirect_uri },
            ];
    const [mappingDialog, setMappingDialog] = useState<{ open: boolean; mapping: SsoGroupMapping | null }>({ open: false, mapping: null });
    const c = p.config;
    const items =
        p.protocol === "SAML"
            ? [
                { label: "IdP entity ID", value: c.idp_entity_id && <code className="font-mono text-xs">{c.idp_entity_id}</code> },
                { label: "Sign-in URL", value: c.sso_url },
                { label: "Certificate", value: c.certificate ? "Stored (PEM)" : null },
                { label: "Single logout URL", value: c.slo_url ?? <span className="text-muted-foreground">Not set: sign-out ends only the Logiqdev session</span> },
                { label: "Metadata URL", value: c.metadata_url },
            ]
            : [
                { label: "Issuer", value: c.issuer },
                { label: "Client ID", value: c.client_id && <code className="font-mono text-xs">{c.client_id}</code> },
                { label: "Client secret", value: p.secret_hints.client_secret ? <code className="font-mono text-xs">{p.secret_hints.client_secret}</code> : <span className="text-danger">Missing</span> },
                { label: "Discovery URL", value: c.discovery_url },
            ];

    return (
        <section className="rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b border-border-soft px-4 py-3">
                <h2 className="mr-auto min-w-0 truncate text-[15px] font-medium text-foreground">{p.name}</h2>
                <Badge variant="info">{getDropdownOptionLabel(SsoProtocolFormOptions, p.protocol)}</Badge>
                <Badge variant={READINESS_VARIANT[readiness]} dot>{getDropdownOptionLabel(SsoReadinessOptions, readiness)}</Badge>
                <Button size="sm" variant="outline" disabled={p.status !== "configured"} loading={test.isPending} onClick={() => test.mutate(p.id)} title={p.status !== "configured" ? "Fill in every required setting first" : undefined}>
                    <FlaskConical /> Test sign-in
                </Button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${p.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={onEdit}><Pencil /> Edit settings</DropdownMenuItem>
                        <DropdownMenuItem className="text-danger focus:text-danger" onSelect={onDelete}><Trash2 /> Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            <div className="grid gap-6 p-4 lg:grid-cols-2">
                <div className="space-y-4">
                    <KeyValueList items={items} />
                    <div className="space-y-3">
                        <div className="text-[13px] font-medium text-foreground">Give these to your identity provider</div>
                        {spFields.map((f) =>
                            f.value ? (
                                <div key={f.label} className="space-y-1.5">
                                    <div className="text-xs text-muted-foreground">{f.label}</div>
                                    <CopyField value={f.value} label={f.label} />
                                </div>
                            ) : null
                        )}
                    </div>
                    {p.last_test && <TestResult result={p.last_test} highlight={justTested} />}
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <div className="text-[13px] font-medium text-foreground">Enable SSO sign-in</div>
                            <div className="text-xs text-muted-foreground">
                                {p.enabled
                                    ? `Members on your verified domains can sign in with ${p.name}.${p.last_sign_in_at ? ` Last SSO sign-in ${formatDateTime(p.last_sign_in_at)}.` : ""}`
                                    : p.tested
                                        ? "The test sign-in succeeded. Turn on to let members sign in with SSO."
                                        : "Run a successful test sign-in first."}
                            </div>
                        </div>
                        <Switch
                            aria-label="Enable SSO sign-in"
                            checked={p.enabled}
                            disabled={settings.isPending || (!p.enabled && (!p.tested || p.status !== "configured"))}
                            onCheckedChange={(v) => settings.mutate({ id: p.id, enabled: v })}
                        />
                    </div>
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <div className="text-[13px] font-medium text-foreground">Auto-provision members</div>
                            <div className="text-xs text-muted-foreground">Create an account and membership on first SSO sign-in, using the mappings. The domain must allow auto-provision too.</div>
                        </div>
                        <Switch
                            aria-label="Auto-provision members"
                            checked={p.auto_provision}
                            disabled={settings.isPending}
                            onCheckedChange={(v) => settings.mutate({ id: p.id, auto_provision: v })}
                        />
                    </div>
                </div>
                <div className="min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[13px] font-medium text-foreground">Group mappings</h3>
                        <Button size="sm" variant="outline" onClick={() => setMappingDialog({ open: true, mapping: null })}><Plus /> Add mapping</Button>
                    </div>
                    {p.group_mappings.length === 0 ? (
                        <EmptyState compact title="No mappings" description="Map identity-provider groups to a role, team, branch and modules." />
                    ) : (
                        <div className="overflow-x-auto rounded-md border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Group</TableHead>
                                        <TableHead>Role</TableHead>
                                        <TableHead className="hidden sm:table-cell">Team · branch</TableHead>
                                        <TableHead className="hidden md:table-cell">Modules</TableHead>
                                        <TableHead className="w-10"><span className="sr-only">Actions</span></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {p.group_mappings.map((m) => (
                                        <TableRow key={m.id}>
                                            <TableCell className="font-mono text-xs">{m.external_group}</TableCell>
                                            <TableCell>{m.role?.name ?? <span className="text-muted-foreground">—</span>}</TableCell>
                                            <TableCell className="hidden sm:table-cell">{[m.team?.name, m.branch?.name].filter(Boolean).join(" · ") || <span className="text-muted-foreground">—</span>}</TableCell>
                                            <TableCell className="hidden md:table-cell" title={m.modules.map((k) => getDropdownOptionLabel(ModuleKeyOptions, k)).join(", ")}>{m.modules.length || <span className="text-muted-foreground">—</span>}</TableCell>
                                            <TableCell>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.external_group}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onSelect={() => setMappingDialog({ open: true, mapping: m })}><Pencil /> Edit</DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            className="text-danger focus:text-danger"
                                                            onSelect={() => removeMapping.mutate({ configId: p.id, mappingId: m.id })}
                                                        >
                                                            <Trash2 /> Remove
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </div>
            </div>
            <ScimSection provider={p} />
            <MappingDialog open={mappingDialog.open} mapping={mappingDialog.mapping} configId={p.id} onOpenChange={(open) => setMappingDialog((s) => ({ ...s, open }))} />
        </section>
    );
}

/** Last test sign-in: who the identity provider vouched for, the groups it sent, and anything that blocks real sign-ins. */
function TestResult({ result: r, highlight }: { result: SsoTestResult; highlight: boolean }) {
    const tone = r.ok ? (r.warnings?.length ? "warning" : "success") : "danger";
    const Icon = r.ok ? (r.warnings?.length ? AlertTriangle : CheckCircle2) : XCircle;
    const toneClass = { success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger" }[tone];
    return (
        <div className={`rounded-md border p-3 text-[13px] ${highlight ? "border-primary" : "border-border"}`} role={highlight ? "status" : undefined}>
            <div className={`mb-2 inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs font-medium ${toneClass}`}>
                <Icon className="size-3.5" />
                {r.ok ? "Test sign-in succeeded" : "Test sign-in failed"}
            </div>
            <div className="space-y-1 text-muted-foreground">
                <div>{formatDateTime(r.at)}</div>
                {r.error && <div className="text-danger">{r.error}</div>}
                {r.email && (
                    <div>
                        Signed in as <span className="text-foreground">{r.name ? `${r.name} · ` : ""}{r.email}</span>
                    </div>
                )}
                {r.groups && (
                    <div className="break-words">
                        Groups: {r.groups.length ? r.groups.map((g) => (r.matched_groups?.includes(g) ? `${g} (mapped)` : g)).join(", ") : "none sent"}
                    </div>
                )}
                {r.warnings?.map((w) => (
                    <div key={w} className="text-warning">{w}</div>
                ))}
            </div>
        </div>
    );
}
