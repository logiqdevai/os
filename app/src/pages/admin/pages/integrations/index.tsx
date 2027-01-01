import { ProviderLogo } from "@/components/integrations/provider-logo";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plug, Star } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { useIntegrationProviders, useIntegrations } from "@/features/admin/integrations/hooks/use-integrations";
import type { IntegrationProviderSpec } from "@/features/admin/integrations/interfaces/integrations.interfaces";
import { IntegrationCategoryFilterOptions, IntegrationCategoryFormOptions } from "@/config/constants/dropdowns/admin/developer-form.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatRelative } from "@/lib/format";
import { IntegrationStatusBadge } from "@/pages/admin/components/status-badges";
import { ConnectIntegrationDialog } from "./components/connect-integration-dialog";
import { Routes } from "@/routes/routes";

/**
 * Integrations — /admin/integrations?category=AI|EMAIL|SMS|PAYMENTS|DESIGN (URL-synced; other modules link here pre-filtered,
 * e.g. Billing → Payment providers opens ?category=PAYMENTS). The filter applies to both sections.
 * @perm VIEW organizations.integrations.read · connect / manage organizations.integrations.manage
 * @api GET /integrations · GET /integrations/providers · POST /integrations
 */
export default function IntegrationsPage() {
    const { filters, setFilter } = useListParams();
    const category = filters.category ?? "all";
    const providers = useIntegrationProviders();
    const connections = useIntegrations({ limit: 100, ...(category !== "all" && { category }) });
    const canManage = usePermission("organizations.integrations.manage");
    const [connecting, setConnecting] = useState<IntegrationProviderSpec | null>(null);
    const rows = connections.data?.data ?? [];
    const available = (providers.data ?? []).filter((p) => category === "all" || p.category === category);

    return (
        <Page width="wide">
            <PageHeader title="Integrations" description="Connect your own OpenAI or Anthropic (Claude), Resend or SMTP, Twilio, Stripe, Viva Wallet or Figma accounts. Every module uses the default connection of its category." />
            <Tabs value={category} onValueChange={(v) => setFilter("category", v)} className="mb-4">
                <TabsList aria-label="Filter by category" className="max-w-full overflow-x-auto">
                    {IntegrationCategoryFilterOptions.map((o) => <TabsTrigger key={o.id} value={o.id}>{o.id === "all" ? "All" : o.label}</TabsTrigger>)}
                </TabsList>
            </Tabs>
            <div className="space-y-6">
                <Section title="Connected">
                    <div className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                        {connections.isPending && <ListSkeleton rows={3} />}
                        {connections.error && <ErrorState error={connections.error} onRetry={() => connections.refetch()} />}
                        {connections.data && rows.length === 0 && <EmptyState compact icon={Plug} title={category === "all" ? "Nothing connected yet" : `No ${getDropdownOptionLabel(IntegrationCategoryFormOptions, category)} provider connected`} description="Connect a provider below." />}
                        {rows.map((c) => (
                            <Link key={c.id} to={Routes.admin.integration(c.id)} className="flex flex-col gap-2 px-4 py-3 hover:bg-border-soft sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex min-w-0 items-center gap-3">
                                <ProviderLogo provider={c.provider} />
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium text-foreground">{c.name}</span>
                                        <Badge>{getDropdownOptionLabel(IntegrationCategoryFormOptions, c.category)}</Badge>
                                        {c.is_default && <Badge variant="violet"><Star className="size-3" /> Default</Badge>}
                                        {c.mode === "TEST" && <Badge variant="warning">Test</Badge>}
                                        {c.credential_source === "PLATFORM" && <Badge variant="info">Provided by Logiqdev</Badge>}
                                    </div>
                                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                        {Object.values(c.secret_hints ?? {}).join(" · ") || "No key stored"}{c.branch ? ` · ${c.branch.name} only` : ""} · verified {c.last_verified_at ? formatRelative(c.last_verified_at) : "never"}
                                    </div>
                                    {c.status === "ERROR" && c.last_error && <div className="mt-0.5 truncate text-xs text-danger">{c.last_error}</div>}
                                </div>
                                </div>
                                <IntegrationStatusBadge status={c.status} />
                            </Link>
                        ))}
                    </div>
                </Section>

                <Section title="Available providers">
                    {providers.isPending && <ListSkeleton rows={2} />}
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {available.map((p) => {
                            const count = rows.filter((r) => r.provider === p.provider).length;
                            return (
                                <div key={p.provider} className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-4">
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="flex min-w-0 items-center gap-2.5"><ProviderLogo provider={p.provider} /><span className="truncate font-medium text-foreground">{p.label}</span></span>
                                            <Badge>{getDropdownOptionLabel(IntegrationCategoryFormOptions, p.category)}</Badge>
                                        </div>
                                        <p className="mt-1 text-[13px] text-muted-foreground">{p.description}</p>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs text-muted-foreground">{count ? `${count} connected` : "Not connected"}</span>
                                        {canManage && <Button size="sm" variant={count ? "outline" : "default"} onClick={() => setConnecting(p)}>{count ? "Add another" : "Connect"}</Button>}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </Section>
            </div>
            <ConnectIntegrationDialog spec={connecting} defaults={rows.filter((r) => r.is_default).map((r) => ({ name: r.name, category: r.category, mode: r.mode }))} onClose={() => setConnecting(null)} />
        </Page>
    );
}
