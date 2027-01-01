import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, ArchiveRestore, ChevronRight, Inbox as InboxIcon, Pencil, Plug, Plus } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { Can } from "@/components/access/can";
import { usePermission } from "@/hooks/use-permission";
import { SaveStatus } from "@/components/ui/save-status";
import { useFormAutosave } from "@/hooks/use-autosave";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { cn } from "@/lib/utils";
import { RoutingStrategyOptions, SupportChannelTypeDescriptionOptions, SupportChannelTypeOptions } from "@/config/constants/dropdowns/support/support.options";
import { useArchiveInbox, useChannels, useCreateInbox, useInboxes, useRestoreInbox, useUpdateInbox } from "@/features/support/hooks/use-support";
import { inboxFormSchema, type InboxFormValues } from "@/features/support/validation-schemas/support.schema";
import type { Inbox } from "@/features/support/interfaces/support.interfaces";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChannelDialog } from "./components/channel-dialog";
import { SignatureField } from "@/pages/support/components/signature-field";
import { TicketProjectPicker } from "@/components/support/support-pickers";
import { ArchivedStateOptions } from "@/config/constants/dropdowns/shared/archived-filter.options";
import { Routes } from "@/routes/routes";

/**
 * Inboxes and channels — /support/channels?tab=inboxes|channels (mockup 13-support `channels`, `channel-create`, `widget`).
 * @perm VIEW support.inboxes.read · create/edit/archive/restore support.inboxes.manage · AI answers support.ai.configure · office hours support.inboxes.manage
 */
export default function ChannelsPage() {
    const [sp, setSp] = useSearchParams();
    const tab = sp.get("tab") ?? "inboxes";
    return (
        <Page width="wide">
            <PageHeader title="Inboxes & channels" description="Shared inboxes route conversations to teams; channels are where customers reach you." />
            <Tabs value={tab} onValueChange={(v) => setSp({ tab: v }, { replace: true })}>
                <TabsList>
                    <TabsTrigger value="inboxes">Inboxes</TabsTrigger>
                    <TabsTrigger value="channels">Channels</TabsTrigger>
                </TabsList>
                <TabsContent value="inboxes" className="mt-4"><InboxesTab /></TabsContent>
                <TabsContent value="channels" className="mt-4"><ChannelsTab /></TabsContent>
            </Tabs>
        </Page>
    );
}

/** Inboxes; the Active / Archived switch lists archived inboxes greyed out with Restore (GET /support/inboxes?archived=true). */
function InboxesTab() {
    const [view, setView] = useState<string>("all");
    const showArchived = view === "true";
    const inboxes = useInboxes(true, showArchived);
    const rows = (inboxes.data ?? []).filter((i) => !!i.archived_at === showArchived);
    const archive = useArchiveInbox();
    const restoreInbox = useRestoreInbox();
    const canManage = usePermission("support.inboxes.manage");
    const [editing, setEditing] = useState<Inbox | null>(null);
    const [open, setOpen] = useState(false);
    const [archiving, setArchiving] = useState<Inbox | null>(null);
    if (inboxes.isLoading) return <ListSkeleton />;
    if (inboxes.error) return <ErrorState error={inboxes.error} onRetry={() => inboxes.refetch()} />;
    return (
        <>
            <div className="mb-3 flex justify-end gap-2">
                <Select value={view} onValueChange={setView}>
                    <SelectTrigger className="w-32" aria-label="Archived"><SelectValue /></SelectTrigger>
                    <SelectContent>{ArchivedStateOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Can permission="support.inboxes.manage"><Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> New inbox</Button></Can>
            </div>
            {!rows.length ? (
                showArchived
                    ? <EmptyState card icon={Archive} title="No archived inboxes" description="Archived inboxes show here; restore one to use it again." />
                    : <EmptyState card icon={InboxIcon} title="No inboxes" description="Create an inbox for each team that answers customers." action={<Can permission="support.inboxes.manage"><Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}><Plus /> New inbox</Button></Can>} />
            ) : (
                <div className="grid gap-3 md:grid-cols-2">
                    {rows.map((i) => (
                        <div key={i.id} className={cn("rounded-lg border border-border bg-card p-4", i.archived_at && "opacity-70")}>
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2"><span className="font-medium text-foreground">{i.name}</span>{i.is_default && <Badge variant="info">Default</Badge>}{i.archived_at && <Badge variant="warning">Archived</Badge>}</div>
                                    {i.description && <p className="text-[13px] text-muted-foreground">{i.description}</p>}
                                </div>
                                {canManage && (i.archived_at ? (
                                    <Button variant="outline" size="sm" onClick={() => restoreInbox.mutate(i.id)}><ArchiveRestore /> Restore</Button>
                                ) : (
                                    <div className="flex gap-1">
                                        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${i.name}`} onClick={() => { setEditing(i); setOpen(true); }}><Pencil /></Button>
                                        {!i.is_default && <Button variant="ghost" size="icon-sm" aria-label={`Archive ${i.name}`} onClick={() => setArchiving(i)}><Archive /></Button>}
                                    </div>
                                ))}
                            </div>
                            <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                                {i.project && <Badge variant="info" title="Project this inbox serves">{i.project.name}{i.project.company ? ` · ${i.project.company.name}` : ""}</Badge>}
                                <Badge variant="neutral">{getDropdownOptionLabel(RoutingStrategyOptions, i.routing_strategy)}</Badge>
                                {i.team && <Badge variant="neutral">{i.team.name}</Badge>}
                                <Badge variant="outline" className="tabular">{i._count?.conversations ?? 0} open conversations</Badge>
                                <Badge variant="outline" className="tabular">{i._count?.tickets ?? 0} open tickets</Badge>
                            </div>
                            {i.channels.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Channels: {i.channels.map((c) => c.name).join(", ")}</p>}
                        </div>
                    ))}
                </div>
            )}
            <InboxDialog open={open} onOpenChange={setOpen} inbox={editing} />
            <ConfirmationDialog
                isOpen={!!archiving}
                onClose={() => setArchiving(null)}
                title={`Archive ${archiving?.name}?`}
                description="Its channels stop receiving conversations. Existing conversations stay."
                confirmText="Archive"
                variant="destructive"
                onConfirm={() => { if (!archiving) return; archive.mutate(archiving.id); setArchiving(null); }}
            />
        </>
    );
}

const toInboxDto = (v: InboxFormValues) => ({ name: v.name, description: v.description || undefined, routing_strategy: v.routing_strategy, signature: v.signature || null, auto_reply_body: v.auto_reply_body || null, project_id: v.project_id || null });

/** New inbox: explicit Create. Existing inbox: valid changes are saved as you edit (no Save button). */
function InboxDialog({ open, onOpenChange, inbox }: { open: boolean; onOpenChange: (o: boolean) => void; inbox: Inbox | null }) {
    const create = useCreateInbox();
    const update = useUpdateInbox();
    const form = useForm<InboxFormValues>({ resolver: zodResolver(inboxFormSchema), defaultValues: { name: "", description: "", routing_strategy: "MANUAL", signature: "", auto_reply_body: "", project_id: null } });
    useEffect(() => {
        if (open) form.reset({ name: inbox?.name ?? "", description: inbox?.description ?? "", routing_strategy: inbox?.routing_strategy ?? "MANUAL", signature: inbox?.signature ?? "", auto_reply_body: inbox?.auto_reply_body ?? "", project_id: inbox?.project_id ?? null });
        // Only when the dialog opens or switches inbox: a background refresh after an autosave must not reset typing.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, inbox?.id, form]);
    const autosave = useFormAutosave(form, (v) => update.mutateAsync({ id: (inbox as Inbox).id, ...toInboxDto(v) }), { enabled: open && !!inbox });
    const close = () => { autosave.flush(); onOpenChange(false); };
    const submit = form.handleSubmit((v) => {
        if (inbox) return close();
        create.mutate(toInboxDto(v), { onSuccess: () => onOpenChange(false) });
    });
    return (
        <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : !create.isPending && close())}>
            <DialogContent className="sm:max-w-lg">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader><DialogTitle className="flex flex-wrap items-center gap-2">{inbox ? "Edit inbox" : "New inbox"}{inbox && <SaveStatus state={autosave} className="font-normal" />}</DialogTitle><DialogDescription>Conversations and tickets are routed into inboxes.</DialogDescription></DialogHeader>
                        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input autoFocus {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                        <FormField control={form.control} name="project_id" render={({ field }) => (
                            <FormItem><FormLabel>Project (optional)</FormLabel>
                                <FormControl><TicketProjectPicker value={field.value} onChange={(id) => field.onChange(id)} known={inbox?.project} enabled={open} /></FormControl>
                                <FormDescription>For an inbox that serves one client project, e.g. the support bubble inside that client&apos;s app. Agents and the AI assistant see the project and client on every conversation, the AI only uses general articles or articles of this project, and tickets default to it.</FormDescription></FormItem>
                        )} />
                        <FormField control={form.control} name="routing_strategy" render={({ field }) => (
                            <FormItem><FormLabel>Assignment</FormLabel>
                                <Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Assignment"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent>{RoutingStrategyOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select></FormItem>
                        )} />
                        <FormField control={form.control} name="auto_reply_body" render={({ field }) => (<FormItem><FormLabel>Automatic reply</FormLabel><FormControl><Textarea rows={3} placeholder="Thanks for reaching out — we usually reply within a few hours." {...field} /></FormControl><FormDescription>Sent on the first customer message. Leave empty for none.</FormDescription></FormItem>)} />
                        <FormField control={form.control} name="signature" render={({ field }) => (<FormItem><FormLabel>Email signature</FormLabel><FormControl><SignatureField value={field.value} onChange={field.onChange} onBlur={field.onBlur} /></FormControl><FormDescription>Added below every email reply your team or the AI assistant sends from this inbox. Plain text or HTML (paste one from a signature generator for links and a logo). Chat widget replies don&apos;t include it. Leave empty to use the default signature from Support settings.</FormDescription><FormMessage /></FormItem>)} />
                        <DialogFooter>
                            {inbox ? (
                                <Button type="button" onClick={close}>Done</Button>
                            ) : (
                                <>
                                    <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={create.isPending}>Cancel</Button>
                                    <Button type="submit" loading={create.isPending}>Create inbox</Button>
                                </>
                            )}
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Channels tab: one compact row per channel (name, type, state, where it points). The row opens the channel page
 * (/support/channels/:id) with the setup, appearance, developer guide, edit and remove.
 */
function ChannelsTab() {
    const channels = useChannels();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    if (channels.isLoading) return <ListSkeleton />;
    if (channels.error) return <ErrorState error={channels.error} onRetry={() => channels.refetch()} />;
    return (
        <>
            <div className="mb-3 flex justify-end">
                <Can permission="support.inboxes.manage"><Button onClick={() => setOpen(true)}><Plug /> Connect channel</Button></Can>
            </div>
            {!channels.data?.length ? (
                <EmptyState card icon={Plug} title="No channels connected" description="Client portal requests always arrive in your default inbox. Connect email or a website widget to receive more." action={<Can permission="support.inboxes.manage"><Button size="sm" onClick={() => setOpen(true)}><Plug /> Connect channel</Button></Can>} />
            ) : (
                <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                    {channels.data.map((c) => (
                        <li key={c.id}>
                            <Link to={Routes.support.channel(c.id)} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-secondary/60 focus-visible:bg-secondary/60 focus-visible:outline-none">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium text-foreground">{c.name}</span>
                                        <Badge variant="neutral">{getDropdownOptionLabel(SupportChannelTypeOptions, c.type)}</Badge>
                                        {c.type === "EMAIL" && (c.verified_at ? <Badge variant="success">Verified</Badge> : <Badge variant="warning">Not verified</Badge>)}
                                        {!c.is_active && <Badge variant="neutral">Paused</Badge>}
                                    </div>
                                    <p className="truncate text-[13px] text-muted-foreground">
                                        {c.email_address ?? (c.widget_key ? (c.allowed_origins.length ? c.allowed_origins.join(", ") : "Any site") : c.phone_number ?? SupportChannelTypeDescriptionOptions[c.type])} · {c.inbox.name}
                                    </p>
                                </div>
                                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            <ChannelDialog open={open} onOpenChange={setOpen} onCreated={(c) => navigate(Routes.support.channel(c.id))} />
        </>
    );
}
