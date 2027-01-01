import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AtSign, CheckCircle2, Globe, MoreHorizontal, Plus, RefreshCw, Star, Trash2, TriangleAlert } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { usePermissions } from "@/hooks/use-permission";
import { SaveStatus } from "@/components/ui/save-status";
import { useAutosave } from "@/hooks/use-autosave";
import { formatRelative } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import {
    useCommSettings, useCreateSenderDomain, useCreateSenderIdentity, useDeleteSenderDomain, useDeleteSenderIdentity, useProviderStatus, useSenderDomains,
    useSenderIdentities, useUpdateCommSettings, useUpdateSenderDomain, useUpdateSenderIdentity, useVerifySenderDomain, useVerifySenderIdentity,
} from "@/features/communications/hooks/use-communications";
import type { CommSettings, SenderDomain, SenderIdentity } from "@/features/communications/interfaces/communications.interfaces";
import { senderIdentityFormSchema, type SenderIdentityFormValues } from "@/features/communications/validation-schemas/communications.schema";
import { CommSenderDomainStatusOptions, CommSenderIdentityStatusOptions } from "@/config/constants/dropdowns/communications/comm-compliance.options";
import { CommChannelFormOptions } from "@/config/constants/dropdowns/communications/comm-channel-form.options";
import { ChannelBadge } from "@/pages/campaigns/components/comm-badges";
import { TrashRetentionCard } from "@/components/trash/trash-retention-card";

const statusVariant = (s: string) => (s === "VERIFIED" ? "success" : s === "FAILED" ? "danger" : "warning") as "success" | "danger" | "warning";

function DomainCard({ domain }: { domain: SenderDomain }) {
    const verify = useVerifySenderDomain();
    const del = useDeleteSenderDomain();
    const [deleting, setDeleting] = useState(false);
    return (
        <div className="rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5">
                <Globe className="size-4 text-muted-foreground" />
                <span className="font-medium text-foreground">{domain.domain}</span>
                <Badge variant={statusVariant(domain.status)}>{getDropdownOptionLabel(CommSenderDomainStatusOptions, domain.status)}</Badge>
                <span className="flex-1 text-xs text-muted-foreground">{domain.last_checked_at ? `Checked ${formatRelative(domain.last_checked_at)}` : ""}</span>
                <Button variant="outline" size="sm" loading={verify.isPending} onClick={() => verify.mutate(domain.id)}>
                    <RefreshCw /> Check DNS
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${domain.domain}`} onClick={() => setDeleting(true)}><Trash2 /></Button>
            </div>
            <TrackingDomainRow domain={domain} />
            {domain.failure_reason && <p className="flex items-start gap-1.5 px-3 pt-2 text-xs text-warning"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />{domain.failure_reason}</p>}
            <div className="overflow-x-auto p-3">
                <table className="w-full min-w-[520px] text-left text-xs">
                    <thead className="text-muted-foreground"><tr><th className="pb-1.5 font-medium">Type</th><th className="pb-1.5 font-medium">Name</th><th className="pb-1.5 font-medium">Value</th><th className="pb-1.5 font-medium">Status</th></tr></thead>
                    <tbody className="align-top">
                        {(domain.dns_records ?? []).map((r, i) => (
                            <tr key={i} className="border-t border-border-soft">
                                <td className="py-1.5 pr-3 text-foreground">{r.record ? `${r.record} · ` : ""}{r.type}</td>
                                <td className="py-1.5 pr-3 font-mono text-foreground">{r.name}</td>
                                <td className="max-w-[280px] break-all py-1.5 pr-3 font-mono text-muted-foreground">{r.value}</td>
                                <td className="py-1.5 text-muted-foreground">{r.status ?? "—"}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <ConfirmationDialog
                isOpen={deleting}
                onClose={() => setDeleting(false)}
                title={`Remove ${domain.domain}?`}
                description="Senders on this domain stop being verified for new sends."
                confirmText="Remove"
                variant="destructive"
                onConfirm={() => { del.mutate(domain.id); setDeleting(false); }}
            />
        </div>
    );
}

const DOMAIN_RE = /^(?=.{3,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/i;

/**
 * Custom tracking domain of a sending domain (PATCH /communications/sender-domains/:id). Saved with the button; its TRACKING
 * CNAME appears in the DNS table below and is checked by "Check DNS".
 */
function TrackingDomainRow({ domain }: { domain: SenderDomain }) {
    const update = useUpdateSenderDomain();
    const [value, setValue] = useState(domain.tracking_domain ?? "");
    useEffect(() => setValue(domain.tracking_domain ?? ""), [domain.tracking_domain]);
    const next = value.trim().toLowerCase();
    const changed = next !== (domain.tracking_domain ?? "");
    const valid = !next || DOMAIN_RE.test(next);
    return (
        <div className="space-y-1.5 border-b border-border-soft px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-foreground">Tracking domain</span>
                {domain.tracking_domain && (domain.tracking_domain_verified_at ? <Badge variant="success">In use</Badge> : <Badge variant="warning">Waiting for DNS</Badge>)}
            </div>
            <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (changed && valid) update.mutate({ id: domain.id, tracking_domain: next || null }); }}>
                <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={`links.${domain.domain}`} className="sm:max-w-xs" aria-label={`Tracking domain for ${domain.domain}`} aria-invalid={!valid} />
                <Button type="submit" variant="outline" size="sm" className="self-start sm:self-center" loading={update.isPending} disabled={!changed || !valid}>{next || !domain.tracking_domain ? "Save" : "Remove"}</Button>
            </form>
            <p className={valid ? "text-xs text-muted-foreground" : "text-xs text-danger"}>
                {valid ? "Optional. Tracked links and open tracking use this domain instead of ours once its CNAME record below is found. Leave empty to use ours." : "Enter a domain like links.youragency.com"}
            </p>
        </div>
    );
}

function DomainsTab() {
    const domains = useSenderDomains();
    const create = useCreateSenderDomain();
    const [domain, setDomain] = useState("");
    const add = () =>
        // The new domain card (with its DNS records) appears in the list.
        create.mutate({ domain: domain.trim() }, { onSuccess: () => setDomain("") });
    return (
        <div className="space-y-4">
            <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (domain.trim()) add(); }}>
                <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="mail.youragency.com" className="sm:max-w-xs" aria-label="Domain" />
                <Button type="submit" loading={create.isPending} disabled={!domain.trim()}><Plus /> Add domain</Button>
            </form>
            {domains.isPending ? <Skeleton className="h-40 w-full" /> : domains.error ? <ErrorState error={domains.error} onRetry={() => domains.refetch()} /> : domains.data.length === 0 ? (
                <EmptyState card icon={Globe} title="No sending domains" description="Verify the domain you send from (SPF and DKIM) so email lands in the inbox." />
            ) : (
                domains.data.map((d) => <DomainCard key={d.id} domain={d} />)
            )}
        </div>
    );
}

function IdentityDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
    const create = useCreateSenderIdentity();
    const form = useForm<SenderIdentityFormValues>({ resolver: zodResolver(senderIdentityFormSchema), defaultValues: { channel: "EMAIL", address: "", display_name: "", reply_to_address: "", is_default: false } });
    useEffect(() => { if (open) form.reset(); }, [open, form]);
    const channel = form.watch("channel");
    const submit = form.handleSubmit((v) =>
        create.mutate({ channel: v.channel, address: v.address, display_name: v.display_name || undefined, reply_to_address: v.reply_to_address || undefined, is_default: v.is_default }, {
            onSuccess: () => onOpenChange(false),
        }),
    );
    return (
        <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-md">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>Add sender</DialogTitle>
                            <DialogDescription>Email senders are verified through their domain. SMS senders use your Twilio number or an alphanumeric id.</DialogDescription>
                        </DialogHeader>
                        <FormField control={form.control} name="channel" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Channel</FormLabel>
                                <Select value={field.value} onValueChange={field.onChange}>
                                    <FormControl><SelectTrigger aria-label="Channel"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent>{CommChannelFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="address" render={({ field }) => (
                            <FormItem><FormLabel>{channel === "EMAIL" ? "Email address" : "Number or sender id"}</FormLabel><FormControl><Input placeholder={channel === "EMAIL" ? "hello@youragency.com" : "+306912345678 or AGENCY"} {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        {channel === "EMAIL" && (
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField control={form.control} name="display_name" render={({ field }) => (
                                    <FormItem><FormLabel>Display name</FormLabel><FormControl><Input placeholder="Agency team" {...field} value={field.value ?? ""} /></FormControl></FormItem>
                                )} />
                                <FormField control={form.control} name="reply_to_address" render={({ field }) => (
                                    <FormItem><FormLabel>Reply-to</FormLabel><FormControl><Input type="email" {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>
                                )} />
                            </div>
                        )}
                        <FormField control={form.control} name="is_default" render={({ field }) => (
                            <FormItem className="flex items-center justify-between gap-3">
                                <div className="space-y-0.5"><FormLabel>Default sender</FormLabel><FormDescription>Used when a message does not pick one.</FormDescription></div>
                                <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Default sender" /></FormControl>
                            </FormItem>
                        )} />
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={create.isPending}>Cancel</Button>
                            <Button type="submit" loading={create.isPending}>Add sender</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

function IdentitiesTab() {
    const identities = useSenderIdentities();
    const update = useUpdateSenderIdentity();
    const verify = useVerifySenderIdentity();
    const del = useDeleteSenderIdentity();
    const [open, setOpen] = useState(false);
    const [deleting, setDeleting] = useState<SenderIdentity | null>(null);
    return (
        <div className="space-y-3">
            <div className="flex justify-end"><Button size="sm" onClick={() => setOpen(true)}><Plus /> Add sender</Button></div>
            {identities.isPending ? <Skeleton className="h-32 w-full" /> : identities.error ? <ErrorState error={identities.error} onRetry={() => identities.refetch()} /> : identities.data.length === 0 ? (
                <EmptyState card icon={AtSign} title="No senders yet" description="Add the addresses and numbers your campaigns are sent from." action={<Button size="sm" onClick={() => setOpen(true)}><Plus /> Add sender</Button>} />
            ) : (
                <ul className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                    {identities.data.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                                    <span className="truncate">{s.display_name ? `${s.display_name} <${s.address}>` : s.address}</span>
                                    {s.is_default && <Star className="size-3.5 shrink-0 fill-current text-warning" aria-label="Default" />}
                                </div>
                                {s.failure_reason && <div className="text-xs text-muted-foreground">{s.failure_reason}</div>}
                            </div>
                            <ChannelBadge channel={s.channel} />
                            <Badge variant={statusVariant(s.status)}>{getDropdownOptionLabel(CommSenderIdentityStatusOptions, s.status)}</Badge>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.address}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onSelect={() => verify.mutate(s.id)}><CheckCircle2 /> Re-check</DropdownMenuItem>
                                    {!s.is_default && <DropdownMenuItem onSelect={() => update.mutate({ id: s.id, is_default: true })}><Star /> Make default</DropdownMenuItem>}
                                    <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setDeleting(s)}><Trash2 /> Remove</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </li>
                    ))}
                </ul>
            )}
            <IdentityDialog open={open} onOpenChange={setOpen} />
            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Remove ${deleting?.address}?`}
                description="Campaigns using this sender will need another one."
                confirmText="Remove"
                variant="destructive"
                onConfirm={() => { if (!deleting) return; del.mutate(deleting.id); setDeleting(null); }}
            />
        </div>
    );
}

function PolicyTab() {
    const settings = useCommSettings();
    if (settings.isPending) return <Skeleton className="h-48 w-full" />;
    if (settings.error) return <ErrorState error={settings.error} onRetry={() => settings.refetch()} />;
    return <PolicyForm s={settings.data} />;
}

/** Saves as you edit (no Save buttons); the status shows next to the first section. */
function PolicyForm({ s }: { s: CommSettings }) {
    const update = useUpdateCommSettings();
    const providers = useProviderStatus();
    const [approval, setApproval] = useState(s.approval_required);
    const [min, setMin] = useState(s.approval_min_recipients ? String(s.approval_min_recipients) : "");
    const [footer, setFooter] = useState(s.footer_address ?? "");
    const [quietStart, setQuietStart] = useState(s.quiet_hours_start ?? "");
    const [quietEnd, setQuietEnd] = useState(s.quiet_hours_end ?? "");
    const [timezone, setTimezone] = useState(s.default_timezone ?? "");
    const [cap, setCap] = useState(s.max_marketing_per_week ? String(s.max_marketing_per_week) : "");
    const [doubleOptIn, setDoubleOptIn] = useState(s.double_opt_in_default);
    // Quiet hours need both ends (or neither); a half-filled window is not sent.
    const quietValid = !!quietStart === !!quietEnd;
    const value = useMemo<Partial<CommSettings>>(
        () => ({
            approval_required: approval, approval_min_recipients: min ? Number(min) : null, footer_address: footer || null,
            quiet_hours_start: quietStart || null, quiet_hours_end: quietEnd || null, default_timezone: timezone || null,
            max_marketing_per_week: cap ? Number(cap) : null, double_opt_in_default: doubleOptIn,
        }),
        [approval, min, footer, quietStart, quietEnd, timezone, cap, doubleOptIn],
    );
    const autosave = useAutosave({ value, blocked: !quietValid, save: (v) => update.mutateAsync(v) });
    return (
        <div className="max-w-2xl space-y-6">
            <div className="flex min-h-4 justify-end"><SaveStatus state={autosave} /></div>
            <Section title="Providers" description="Provider keys are managed in Admin → Integrations; they are never stored here.">
                <div className="grid gap-2 sm:grid-cols-2">
                    {(["email", "sms"] as const).map((k) => {
                        const p = providers.data?.[k];
                        return (
                            <div key={k} className="rounded-lg border border-border bg-card p-3 text-[13px]">
                                <div className="flex items-center gap-2 font-medium text-foreground">{k === "email" ? "Email" : "SMS"} {p?.connected ? <Badge variant="success">Connected</Badge> : <Badge variant="warning">Not connected</Badge>}</div>
                                <p className="mt-1 text-xs text-muted-foreground">{p?.connected ? p.name : p?.reason}</p>
                            </div>
                        );
                    })}
                </div>
            </Section>
            <Section title="Approval">
                <div className="space-y-3 rounded-lg border border-border bg-card p-4">
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <div className="text-[13px] font-medium text-foreground">Campaigns need approval</div>
                            <p className="text-xs text-muted-foreground">Someone with approve permission reviews a campaign before it can be sent.</p>
                        </div>
                        <Switch checked={approval} onCheckedChange={setApproval} aria-label="Campaigns need approval" />
                    </div>
                    {approval && (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <span className="text-[13px] text-foreground">Only from</span>
                            <Input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} className="w-full sm:w-28" placeholder="any size" aria-label="Minimum recipients" />
                            <span className="text-[13px] text-foreground">recipients</span>
                        </div>
                    )}
                </div>
            </Section>
            <Section title="Quiet hours" description="Campaign messages due inside this window wait until it ends. Transactional messages and notifications are never delayed.">
                <div className="space-y-3 rounded-lg border border-border bg-card p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <span className="text-[13px] text-foreground">From</span>
                        <Input type="time" value={quietStart} onChange={(e) => setQuietStart(e.target.value)} className="w-full sm:w-32" aria-label="Quiet hours start" />
                        <span className="text-[13px] text-foreground">to</span>
                        <Input type="time" value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} className="w-full sm:w-32" aria-label="Quiet hours end" />
                        {(quietStart || quietEnd) && <Button variant="ghost" size="sm" onClick={() => { setQuietStart(""); setQuietEnd(""); }}>Clear</Button>}
                    </div>
                    {!quietValid && <p className="text-xs text-danger">Set both the start and the end.</p>}
                    <div className="space-y-1.5">
                        <div className="text-[13px] font-medium text-foreground">Time zone</div>
                        <TimezoneSelect value={timezone} onChange={setTimezone} emptyLabel="UTC" className="sm:max-w-sm" aria-label="Default time zone" />
                        <p className="text-xs text-muted-foreground">Used for quiet hours and scheduling. Campaigns sent in each recipient&apos;s time zone use theirs.</p>
                    </div>
                </div>
            </Section>
            <Section title="Frequency cap" description="The most campaign messages one person gets in any 7 days, across channels. Messages over the cap are skipped. Test sends don't count.">
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center">
                    <span className="text-[13px] text-foreground">At most</span>
                    <Input inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value.replace(/\D/g, "").replace(/^0+/, ""))} className="w-full sm:w-28" placeholder="no cap" aria-label="Messages per week" />
                    <span className="text-[13px] text-foreground">messages per week</span>
                </div>
            </Section>
            <Section title="Consent">
                <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
                    <div>
                        <div className="text-[13px] font-medium text-foreground">Double opt-in</div>
                        <p className="text-xs text-muted-foreground">New subscribers get a confirmation link (valid 7 days) and only count as opted in once they click it. Turn off to record opt-ins directly.</p>
                    </div>
                    <Switch checked={doubleOptIn} onCheckedChange={setDoubleOptIn} aria-label="Double opt-in" />
                </div>
            </Section>
            <Section title="Email footer" description="Postal address shown in the unsubscribe footer of marketing email (required by anti-spam law in most countries).">
                <Input value={footer} onChange={(e) => setFooter(e.target.value)} placeholder="Agency Ltd, 10 Ermou St, Athens 10563, Greece" aria-label="Footer address" />
            </Section>
        </div>
    );
}

/**
 * /campaigns/senders?tab=domains|identities|policy|trash
 * @perm domains & senders communications.sender_identities.manage (sensitive) · policy communications.settings.manage (sensitive)
 *       · trash tab any Campaigns delete key or communications.trash.manage (saving the period needs communications.trash.manage)
 * @api GET/POST /communications/sender-domains · POST /:id/verify · GET/POST/PATCH /communications/sender-identities · GET/PATCH /communications/settings
 */
export default function SendersPage() {
    const { can, canAny } = usePermissions();
    const canSenders = can("communications.sender_identities.manage");
    const canSettings = can("communications.settings.manage");
    const canTrash = canAny("communications.trash.manage", "communications.campaigns.delete", "communications.templates.delete", "communications.segments.delete", "communications.recipient_lists.delete");
    const [sp, setSp] = useSearchParams();
    const tab = sp.get("tab") ?? (canSenders ? "identities" : "policy");
    return (
        <Page>
            <PageHeader title="Senders & settings" description="Where your email and SMS come from, and the rules every campaign follows." />
            <Tabs value={tab} onValueChange={(v) => setSp(new URLSearchParams({ tab: v }), { replace: true })}>
                <TabsList>
                    {canSenders && <TabsTrigger value="identities">Senders</TabsTrigger>}
                    {canSenders && <TabsTrigger value="domains">Domains</TabsTrigger>}
                    {canSettings && <TabsTrigger value="policy">Policy</TabsTrigger>}
                    {canTrash && <TabsTrigger value="trash">Trash</TabsTrigger>}
                </TabsList>
                {canSenders && <TabsContent value="identities" className="pt-3">{tab === "identities" && <IdentitiesTab />}</TabsContent>}
                {canSenders && <TabsContent value="domains" className="pt-3">{tab === "domains" && <DomainsTab />}</TabsContent>}
                {canSettings && <TabsContent value="policy" className="pt-3">{tab === "policy" && <PolicyTab />}</TabsContent>}
                {canTrash && <TabsContent value="trash" className="max-w-2xl pt-3"><TrashRetentionCard module="COMMUNICATION" /></TabsContent>}
            </Tabs>
        </Page>
    );
}
