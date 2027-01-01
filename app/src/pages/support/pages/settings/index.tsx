import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, Plus } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, ListSkeleton, PageSkeleton } from "@/components/ui/states";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SaveStatus } from "@/components/ui/save-status";
import { useAutosave } from "@/hooks/use-autosave";
import { usePermissions } from "@/hooks/use-permission";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { TicketPriorityFormOptions, TicketStatusCategoryOptions } from "@/config/constants/dropdowns/support/support.options";
import {
    useArchiveTicketCategory,
    useArchiveTicketStatus,
    useCreateTicketCategory,
    useCreateTicketStatus,
    useInboxes,
    useRestoreTicketCategory,
    useRestoreTicketStatus,
    useSlaPolicies,
    useSupportSettings,
    useTicketCategories,
    useTicketStatuses,
    useUpdateSupportSettings,
    useUpdateTicketStatus,
} from "@/features/support/hooks/use-support";
import type { SupportSettings, TicketStatusCategory, TicketStatusRow } from "@/features/support/interfaces/support.interfaces";
import { TicketStatusBadge } from "@/components/support/support-badges";
import { SignatureField } from "@/pages/support/components/signature-field";
import { TrashRetentionCard } from "@/components/trash/trash-retention-card";

const NONE = "__none";

/**
 * Support settings — /support/settings?tab=general|csat|ai|statuses|categories|trash (mockup 13-support `settings`, `setup`).
 * @perm support.settings.manage · AI tab support.ai.configure · trash period support.trash.manage (read-only otherwise)
 * Statuses / Categories list their archived rows greyed out under "Archived" with Restore (GET …?archived=true · POST …/:id/restore).
 */
export default function SupportSettingsPage() {
    const [sp, setSp] = useSearchParams();
    const tab = sp.get("tab") ?? "general";
    const settings = useSupportSettings();
    const canAi = usePermissions().can("support.ai.configure");
    return (
        <Page width="narrow">
            <PageHeader title="Support settings" description="Ticket numbering, lifecycle, satisfaction surveys and ticket setup." />
            <Tabs value={tab} onValueChange={(v) => setSp({ tab: v }, { replace: true })}>
                <TabsList className="max-w-full overflow-x-auto">
                    <TabsTrigger value="general">General</TabsTrigger>
                    <TabsTrigger value="csat">Satisfaction</TabsTrigger>
                    {canAi && <TabsTrigger value="ai">AI</TabsTrigger>}
                    <TabsTrigger value="statuses">Statuses</TabsTrigger>
                    <TabsTrigger value="categories">Categories</TabsTrigger>
                    <TabsTrigger value="trash">Trash</TabsTrigger>
                </TabsList>
                <TabsContent value="general" className="mt-4">{settings.isLoading ? <PageSkeleton /> : settings.error || !settings.data ? <ErrorState error={settings.error} onRetry={() => settings.refetch()} /> : <GeneralTab s={settings.data} />}</TabsContent>
                <TabsContent value="csat" className="mt-4">{settings.data ? <CsatTab s={settings.data} /> : <ListSkeleton />}</TabsContent>
                {canAi && <TabsContent value="ai" className="mt-4">{settings.data ? <AiTab s={settings.data} /> : <ListSkeleton />}</TabsContent>}
                <TabsContent value="statuses" className="mt-4"><StatusesTab /></TabsContent>
                <TabsContent value="categories" className="mt-4"><CategoriesTab /></TabsContent>
                <TabsContent value="trash" className="mt-4"><TrashRetentionCard module="SUPPORT" /></TabsContent>
            </Tabs>
        </Page>
    );
}

/** Archived configuration rows (greyed out) with Restore; nothing when there are none. */
function ArchivedRows({ rows, onRestore }: { rows: { id: string; name: string }[]; onRestore: (id: string) => void }) {
    if (!rows.length) return null;
    return (
        <div className="border-t border-border-soft pt-3">
            <div className="mb-1 text-xs font-medium text-muted-foreground">Archived</div>
            <ul className="divide-y divide-border-soft">
                {rows.map((r) => (
                    <li key={r.id} className="flex items-center gap-2 py-2 text-[13px]">
                        <span className="text-muted-foreground">{r.name}</span>
                        <Button className="ml-auto" variant="ghost" size="sm" onClick={() => onRestore(r.id)}><ArchiveRestore /> Restore</Button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Card({ children, status }: { children: ReactNode; status?: ReactNode }) {
    return (
        <div className="space-y-4 rounded-lg border border-border bg-card p-4 md:p-5">
            {status && <div className="-mb-2 flex min-h-4 justify-end">{status}</div>}
            {children}
        </div>
    );
}

const num = (v: string) => (v.trim() === "" ? null : Number(v));

/** Saves as you edit (no Save button); an invalid prefix keeps its inline error and is not sent. */
function GeneralTab({ s }: { s: SupportSettings }) {
    const update = useUpdateSupportSettings();
    const inboxes = useInboxes();
    const policies = useSlaPolicies();
    const [form, setForm] = useState({ prefix: s.ticket_prefix, inbox: s.default_inbox_id ?? NONE, sla: s.default_sla_policy_id ?? NONE, autoClose: String(s.auto_close_after_days ?? ""), reopen: String(s.reopen_window_days ?? ""), inactivity: String(s.inactivity_after_hours ?? ""), signature: s.default_signature ?? "" });
    const prefixValid = /^[A-Z]{2,6}$/.test(form.prefix);
    const payload = useMemo(
        () => ({
            ticket_prefix: form.prefix,
            ...(form.inbox !== NONE && { default_inbox_id: form.inbox }),
            ...(form.sla !== NONE && { default_sla_policy_id: form.sla }),
            auto_close_after_days: num(form.autoClose),
            reopen_window_days: num(form.reopen),
            inactivity_after_hours: num(form.inactivity),
            default_signature: form.signature || null,
        }),
        [form],
    );
    const autosave = useAutosave({ value: payload, enabled: prefixValid, save: (v) => update.mutateAsync(v) });
    return (
        <Card status={<SaveStatus state={autosave} />}>
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                    <Label htmlFor="prefix">Ticket prefix</Label>
                    <Input id="prefix" value={form.prefix} maxLength={6} aria-invalid={!prefixValid} aria-describedby="prefix-hint" onChange={(e) => setForm({ ...form, prefix: e.target.value.toUpperCase() })} />
                    <p id="prefix-hint" className={prefixValid ? "text-xs text-muted-foreground" : "text-xs text-danger"}>{prefixValid ? `New tickets: ${form.prefix}-1042` : "2–6 uppercase letters"}</p>
                </div>
                <div className="space-y-1.5"><Label>Default inbox</Label>
                    <Select value={form.inbox} onValueChange={(v) => setForm({ ...form, inbox: v })}><SelectTrigger aria-label="Default inbox"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>Not set</SelectItem>{inboxes.data?.map((i) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1.5"><Label>Default SLA policy</Label>
                    <Select value={form.sla} onValueChange={(v) => setForm({ ...form, sla: v })}><SelectTrigger aria-label="Default SLA policy"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>Not set</SelectItem>{policies.data?.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1.5"><Label htmlFor="autoclose">Close resolved tickets after (days)</Label><Input id="autoclose" type="number" min={1} max={365} value={form.autoClose} onChange={(e) => setForm({ ...form, autoClose: e.target.value })} placeholder="Never" /></div>
                <div className="space-y-1.5"><Label htmlFor="reopen">Clients may reopen within (days)</Label><Input id="reopen" type="number" min={1} max={365} value={form.reopen} onChange={(e) => setForm({ ...form, reopen: e.target.value })} placeholder="Always" /></div>
                <div className="space-y-1.5"><Label htmlFor="inactivity">Flag tickets inactive after (hours)</Label><Input id="inactivity" type="number" min={1} max={8760} value={form.inactivity} onChange={(e) => setForm({ ...form, inactivity: e.target.value })} placeholder="Off" aria-describedby="inactivity-hint" /><p id="inactivity-hint" className="text-xs text-muted-foreground">Open tickets with no reply for this long are marked inactive and the assignee is notified. Automations can use the &ldquo;Ticket inactive&rdquo; trigger.</p></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="signature">Default email signature</Label><SignatureField id="signature" value={form.signature} onChange={(signature) => setForm({ ...form, signature })} /><p className="text-xs text-muted-foreground">Added below email replies from inboxes that have no signature of their own. Plain text or HTML. Chat widget replies don&apos;t include it.</p></div>
        </Card>
    );
}

/** Saves as you edit (no Save button). */
function CsatTab({ s }: { s: SupportSettings }) {
    const update = useUpdateSupportSettings();
    const [form, setForm] = useState({ enabled: s.csat_enabled, delay: String(s.csat_delay_minutes), scale: s.csat_scale, question: s.csat_question ?? "", thanks: s.csat_thank_you ?? "", threshold: String(s.csat_follow_up_threshold ?? "") });
    const payload = useMemo(
        () => ({ csat_enabled: form.enabled, csat_delay_minutes: Number(form.delay || 0), csat_scale: form.scale, csat_question: form.question || null, csat_thank_you: form.thanks || null, csat_follow_up_threshold: num(form.threshold) }),
        [form],
    );
    const autosave = useAutosave({ value: payload, save: (v) => update.mutateAsync(v) });
    return (
        <Card status={<SaveStatus state={autosave} />}>
            <label className="flex items-center justify-between gap-3 text-[13px]"><span>Ask clients to rate resolved tickets and conversations</span><Switch checked={form.enabled} onCheckedChange={(v) => setForm({ ...form, enabled: v })} aria-label="CSAT enabled" /></label>
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5"><Label>Scale</Label>
                    <Select value={form.scale} onValueChange={(v) => setForm({ ...form, scale: v as SupportSettings["csat_scale"] })}><SelectTrigger aria-label="Scale"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="STARS_5">1–5 stars</SelectItem><SelectItem value="THUMBS">Thumbs up / down</SelectItem></SelectContent></Select></div>
                <div className="space-y-1.5"><Label htmlFor="delay">Send after (minutes)</Label><Input id="delay" type="number" min={0} value={form.delay} onChange={(e) => setForm({ ...form, delay: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="threshold">Follow up at or below</Label><Input id="threshold" type="number" min={1} max={5} value={form.threshold} onChange={(e) => setForm({ ...form, threshold: e.target.value })} placeholder="Off" /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="question">Question</Label><Input id="question" value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} placeholder="How would you rate the support you received?" /></div>
            <div className="space-y-1.5"><Label htmlFor="thanks">Thank-you message</Label><Input id="thanks" value={form.thanks} onChange={(e) => setForm({ ...form, thanks: e.target.value })} placeholder="Thank you for your feedback." /></div>
        </Card>
    );
}

/** AI settings (support.ai.configure): saved as you edit, sent separately from the general settings. */
function AiTab({ s }: { s: SupportSettings }) {
    const update = useUpdateSupportSettings();
    const [form, setForm] = useState({
        agent: s.ai_agent_enabled, replyApproval: s.ai_require_reply_approval, taskApproval: s.ai_require_task_approval,
        model: s.ai_model ?? "", threshold: s.ai_auto_classify_threshold == null ? "" : String(Math.round(Number(s.ai_auto_classify_threshold) * 100)),
        intents: s.ai_escalation_intents.join(", "),
    });
    const threshold = num(form.threshold);
    const thresholdValid = threshold === null || (Number.isInteger(threshold) && threshold >= 0 && threshold <= 100);
    const payload = useMemo(
        () => ({
            ai_agent_enabled: form.agent, ai_require_reply_approval: form.replyApproval, ai_require_task_approval: form.taskApproval,
            ai_model: form.model.trim() || null, ai_auto_classify_threshold: threshold === null ? null : threshold / 100,
            ai_escalation_intents: form.intents.split(",").map((x) => x.trim()).filter(Boolean),
        }),
        [form, threshold],
    );
    const autosave = useAutosave({ value: payload, blocked: !thresholdValid, save: (v) => update.mutateAsync(v) });
    const row = (key: "agent" | "replyApproval" | "taskApproval", label: string, help: string) => (
        <div className="flex items-center justify-between gap-4">
            <div><div className="text-[13px] font-medium text-foreground">{label}</div><p className="text-xs text-muted-foreground">{help}</p></div>
            <Switch checked={form[key]} onCheckedChange={(v) => setForm({ ...form, [key]: v })} aria-label={label} />
        </div>
    );
    return (
        <Card status={<SaveStatus state={autosave} />}>
            {!s.ai_provider_connected && <p className="rounded-md border border-border-soft bg-muted px-3 py-2 text-xs text-muted-foreground">No AI connection yet. Connect OpenAI or Anthropic in Admin → Integrations for these settings to take effect.</p>}
            {row("agent", "AI agent", "Lets channels answer customers with the AI agent. Each channel still turns it on for itself.")}
            {row("replyApproval", "AI replies need approval", "A person approves AI replies before they are sent.")}
            {row("taskApproval", "AI tasks need approval", "Channels that create work automatically propose tasks for a person to accept, edit or reject instead of creating them.")}
            <div className="grid gap-4 border-t border-border-soft pt-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                    <Label htmlFor="ai-model">Model</Label>
                    <Input id="ai-model" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Connection default" aria-describedby="ai-model-hint" />
                    <p id="ai-model-hint" className="text-xs text-muted-foreground">Model ID from your AI connection, e.g. claude-sonnet-5-6. Used for replies, summaries and drafts. Leave empty for the connection&apos;s default.</p>
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="ai-threshold">Create work automatically from (% sure)</Label>
                    <Input id="ai-threshold" type="number" min={0} max={100} value={form.threshold} onChange={(e) => setForm({ ...form, threshold: e.target.value })} placeholder="Channel setting" aria-invalid={!thresholdValid} aria-describedby="ai-threshold-hint" />
                    <p id="ai-threshold-hint" className={thresholdValid ? "text-xs text-muted-foreground" : "text-xs text-danger"}>{thresholdValid ? "Below this, a detected ticket or task becomes a proposal for a person. Empty: each channel's minimum decides." : "Enter a whole number from 0 to 100"}</p>
                </div>
            </div>
            <div className="space-y-1.5">
                <Label htmlFor="ai-intents">Always hand over to a person when a customer says</Label>
                <Input id="ai-intents" value={form.intents} onChange={(e) => setForm({ ...form, intents: e.target.value })} placeholder="cancel my contract, lawyer" aria-describedby="ai-intents-hint" />
                <p id="ai-intents-hint" className="text-xs text-muted-foreground">Comma-separated phrases, on every channel, in addition to each channel&apos;s own.</p>
            </div>
        </Card>
    );
}

function StatusesTab() {
    const statuses = useTicketStatuses();
    const create = useCreateTicketStatus();
    const update = useUpdateTicketStatus();
    const archive = useArchiveTicketStatus();
    const archived = useTicketStatuses(true, true);
    const restoreStatus = useRestoreTicketStatus();
    const [name, setName] = useState("");
    const [category, setCategory] = useState<TicketStatusCategory>("OPEN");
    const [archiving, setArchiving] = useState<TicketStatusRow | null>(null);
    const [replacement, setReplacement] = useState<string>(NONE);
    if (statuses.isLoading) return <ListSkeleton />;
    if (statuses.error) return <ErrorState error={statuses.error} onRetry={() => statuses.refetch()} />;
    return (
        <Card>
            <ul className="divide-y divide-border-soft">
                {statuses.data?.map((st) => (
                    <li key={st.id} className="flex flex-wrap items-center gap-2 py-2.5">
                        <TicketStatusBadge status={st} />
                        <span className="text-xs text-muted-foreground">{getDropdownOptionLabel(TicketStatusCategoryOptions, st.category)}{st.is_default ? " · default" : ""} · {st._count?.tickets ?? 0} tickets</span>
                        <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">Pauses SLA <Switch checked={!!st.pauses_sla} onCheckedChange={(v) => update.mutate({ id: st.id, pauses_sla: v })} aria-label={`${st.name} pauses SLA`} /></label>
                        {!st.is_default && <Button variant="ghost" size="icon-sm" aria-label={`Archive ${st.name}`} onClick={() => { setArchiving(st); setReplacement(NONE); }}><Archive /></Button>}
                    </li>
                ))}
            </ul>
            <ArchivedRows rows={archived.data?.filter((x) => x.archived_at) ?? []} onRestore={(id) => restoreStatus.mutate(id)} />
            <div className="flex flex-col gap-2 border-t border-border-soft pt-4 sm:flex-row">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New status name" aria-label="New status name" />
                <Select value={category} onValueChange={(v) => setCategory(v as TicketStatusCategory)}><SelectTrigger className="sm:w-52" aria-label="Category"><SelectValue /></SelectTrigger><SelectContent>{TicketStatusCategoryOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select>
                <Button loading={create.isPending} disabled={!name.trim()} onClick={() => create.mutate({ name: name.trim(), category }, { onSuccess: () => setName("") })}><Plus /> Add</Button>
            </div>
            <Dialog open={!!archiving} onOpenChange={(o) => !o && setArchiving(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Archive "{archiving?.name}"?</DialogTitle>
                        <DialogDescription>{archiving?._count?.tickets ? `${archiving._count.tickets} tickets use this status. Move them to another status first.` : "No tickets use this status."}</DialogDescription>
                    </DialogHeader>
                    {!!archiving?._count?.tickets && (
                        <Select value={replacement} onValueChange={setReplacement}><SelectTrigger aria-label="Replacement status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>Pick a status</SelectItem>{statuses.data?.filter((x) => x.id !== archiving.id).map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select>
                    )}
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setArchiving(null)}>Cancel</Button>
                        <Button variant="destructive" disabled={!!archiving?._count?.tickets && replacement === NONE} onClick={() => { if (!archiving) return; archive.mutate({ id: archiving.id, replacement_status_id: replacement !== NONE ? replacement : undefined }); setArchiving(null); }}>Archive</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    );
}

function CategoriesTab() {
    const categories = useTicketCategories();
    const create = useCreateTicketCategory();
    const archive = useArchiveTicketCategory();
    const archived = useTicketCategories(true, true);
    const restoreCategory = useRestoreTicketCategory();
    const [name, setName] = useState("");
    const [priority, setPriority] = useState<string>(NONE);
    if (categories.isLoading) return <ListSkeleton />;
    if (categories.error) return <ErrorState error={categories.error} onRetry={() => categories.refetch()} />;
    return (
        <Card>
            {categories.data?.length ? (
                <ul className="divide-y divide-border-soft">
                    {categories.data.map((c) => (
                        <li key={c.id} className="flex items-center gap-2 py-2.5 text-[13px]">
                            <span className="font-medium text-foreground">{c.name}</span>
                            {c.default_priority && <Badge variant="neutral">{getDropdownOptionLabel(TicketPriorityFormOptions, c.default_priority)}</Badge>}
                            <span className="text-xs text-muted-foreground">{c._count?.tickets ?? 0} tickets</span>
                            <Button className="ml-auto" variant="ghost" size="icon-sm" aria-label={`Archive ${c.name}`} onClick={() => archive.mutate(c.id)}><Archive /></Button>
                        </li>
                    ))}
                </ul>
            ) : (
                <EmptyState compact title="No categories yet" description="Categories route tickets and power reports." />
            )}
            <ArchivedRows rows={archived.data?.filter((x) => x.archived_at) ?? []} onRestore={(id) => restoreCategory.mutate(id)} />
            <div className="flex flex-col gap-2 border-t border-border-soft pt-4 sm:flex-row">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" aria-label="New category name" />
                <Select value={priority} onValueChange={setPriority}><SelectTrigger className="sm:w-44" aria-label="Default priority"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>No default priority</SelectItem>{TicketPriorityFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select>
                <Button loading={create.isPending} disabled={!name.trim()} onClick={() => create.mutate({ name: name.trim(), ...(priority !== NONE && { default_priority: priority }) }, { onSuccess: () => setName("") })}><Plus /> Add</Button>
            </div>
        </Card>
    );
}
