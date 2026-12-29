import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, Inbox as InboxIcon, Pencil, Plug, Plus } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
import { RoutingStrategyOptions, SupportChannelTypeDescriptionOptions, SupportChannelTypeOptions } from "@/config/constants/dropdowns/support/support.options";
import { useArchiveInbox, useChannels, useCreateChannel, useCreateInbox, useInboxes, useUpdateChannel, useUpdateInbox } from "@/features/support/hooks/use-support";
import { channelFormSchema, inboxFormSchema, type ChannelFormValues, type InboxFormValues } from "@/features/support/validation-schemas/support.schema";
import type { Inbox, SupportChannel } from "@/features/support/interfaces/support.interfaces";
import { useSearchParams } from "react-router-dom";
import { WidgetSetup } from "./components/widget-setup";
import { EmailSetup } from "./components/email-setup";
import { ChannelAutomationRow } from "./components/channel-automation";
import { SignatureField } from "../../components/signature-field";

/**
 * Inboxes and channels — /support/channels?tab=inboxes|channels (mockup 13-support `channels`, `channel-create`, `widget`).
 * @perm VIEW support.inboxes.read · create/edit/archive support.inboxes.manage · AI answers support.ai.configure · office hours support.inboxes.manage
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

function InboxesTab() {
    const inboxes = useInboxes();
    const archive = useArchiveInbox();
    const canManage = usePermission("support.inboxes.manage");
    const [editing, setEditing] = useState<Inbox | null>(null);
    const [open, setOpen] = useState(false);
    const [archiving, setArchiving] = useState<Inbox | null>(null);
    if (inboxes.isLoading) return <ListSkeleton />;
    if (inboxes.error) return <ErrorState error={inboxes.error} onRetry={() => inboxes.refetch()} />;
    return (
        <>
            <div className="mb-3 flex justify-end">
                <Can permission="support.inboxes.manage"><Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> New inbox</Button></Can>
            </div>
            {!inboxes.data?.length ? (
                <EmptyState card icon={InboxIcon} title="No inboxes" description="Create an inbox for each team that answers customers." action={<Can permission="support.inboxes.manage"><Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}><Plus /> New inbox</Button></Can>} />
            ) : (
                <div className="grid gap-3 md:grid-cols-2">
                    {inboxes.data.map((i) => (
                        <div key={i.id} className="rounded-lg border border-border bg-card p-4">
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2"><span className="font-medium text-foreground">{i.name}</span>{i.is_default && <Badge variant="info">Default</Badge>}</div>
                                    {i.description && <p className="text-[13px] text-muted-foreground">{i.description}</p>}
                                </div>
                                {canManage && (
                                    <div className="flex gap-1">
                                        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${i.name}`} onClick={() => { setEditing(i); setOpen(true); }}><Pencil /></Button>
                                        {!i.is_default && <Button variant="ghost" size="icon-sm" aria-label={`Archive ${i.name}`} onClick={() => setArchiving(i)}><Archive /></Button>}
                                    </div>
                                )}
                            </div>
                            <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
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

const toInboxDto = (v: InboxFormValues) => ({ name: v.name, description: v.description || undefined, routing_strategy: v.routing_strategy, signature: v.signature || null, auto_reply_body: v.auto_reply_body || null });

/** New inbox: explicit Create. Existing inbox: valid changes are saved as you edit (no Save button). */
function InboxDialog({ open, onOpenChange, inbox }: { open: boolean; onOpenChange: (o: boolean) => void; inbox: Inbox | null }) {
    const create = useCreateInbox();
    const update = useUpdateInbox();
    const form = useForm<InboxFormValues>({ resolver: zodResolver(inboxFormSchema), defaultValues: { name: "", description: "", routing_strategy: "MANUAL", signature: "", auto_reply_body: "" } });
    useEffect(() => {
        if (open) form.reset({ name: inbox?.name ?? "", description: inbox?.description ?? "", routing_strategy: inbox?.routing_strategy ?? "MANUAL", signature: inbox?.signature ?? "", auto_reply_body: inbox?.auto_reply_body ?? "" });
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

function ChannelsTab() {
    const channels = useChannels();
    const update = useUpdateChannel();
    const canManage = usePermission("support.inboxes.manage");
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState<SupportChannel | null>(null);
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
                <div className="space-y-3">
                    {channels.data.map((c) => (
                        <div key={c.id} className="rounded-lg border border-border bg-card p-4">
                            <div className="flex flex-wrap items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium text-foreground">{c.name}</span>
                                        <Badge variant="neutral">{getDropdownOptionLabel(SupportChannelTypeOptions, c.type)}</Badge>
                                        {c.verified_at ? <Badge variant="success">Verified</Badge> : <Badge variant="warning">Not verified</Badge>}
                                        {!c.is_active && <Badge variant="neutral">Inactive</Badge>}
                                    </div>
                                    <p className="text-[13px] text-muted-foreground">{c.email_address ?? SupportChannelTypeDescriptionOptions[c.type]} · {c.inbox.name}</p>
                                </div>
                                {canManage && <Button size="sm" variant="ghost" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}><Pencil /> Edit</Button>}
                                {canManage && (
                                    <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
                                        Active
                                        <Switch checked={c.is_active} onCheckedChange={(v) => update.mutate({ id: c.id, is_active: v })} aria-label={`${c.name} active`} />
                                    </label>
                                )}
                            </div>
                            {c.widget_key && <WidgetSetup channel={c} canManage={canManage} />}
                            {c.type === "EMAIL" && <EmailSetup channel={c} canManage={canManage} />}
                            <ChannelAutomationRow channel={c} />
                        </div>
                    ))}
                </div>
            )}
            <ChannelDialog open={open} onOpenChange={setOpen} />
            <ChannelDialog channel={editing ?? undefined} open={!!editing} onOpenChange={(o) => !o && setEditing(null)} />
        </>
    );
}

/**
 * Connect a channel, or edit one (`channel` given): name, inbox, inbound address (email) and allowed sites (widget / chat / API).
 * The type cannot change. A new email address must receive an email again before the channel shows as verified.
 * @perm support.inboxes.manage · @api POST /support/channels · PATCH /support/channels/:id · @audit support_channel.created / .updated
 */
function ChannelDialog({ channel, open, onOpenChange }: { channel?: SupportChannel; open: boolean; onOpenChange: (o: boolean) => void }) {
    const inboxes = useInboxes(open);
    const create = useCreateChannel();
    const update = useUpdateChannel();
    const pending = create.isPending || update.isPending;
    const form = useForm<ChannelFormValues>({ resolver: zodResolver(channelFormSchema), defaultValues: { inbox_id: "", type: "EMAIL", name: "", email_address: "", allowed_origins: "" } });
    const type = form.watch("type");
    useEffect(() => {
        if (!open) return;
        form.reset(channel
            ? { inbox_id: channel.inbox_id, type: channel.type, name: channel.name, email_address: channel.email_address ?? "", allowed_origins: channel.allowed_origins.join(", ") }
            : { inbox_id: inboxes.data?.find((i) => i.is_default)?.id ?? "", type: "EMAIL", name: "", email_address: "", allowed_origins: "" });
    }, [open, channel, inboxes.data, form]);
    const submit = form.handleSubmit((v) => {
        const dto = { inbox_id: v.inbox_id, name: v.name, email_address: v.email_address || undefined, allowed_origins: (v.allowed_origins ?? "").split(/[\s,]+/).filter(Boolean) };
        if (channel) update.mutate({ id: channel.id, ...dto }, { onSuccess: () => onOpenChange(false) });
        else create.mutate({ ...dto, type: v.type }, { onSuccess: () => onOpenChange(false) });
    });
    const addressChanged = !!channel?.email_address && (form.watch("email_address") ?? "").trim().toLowerCase() !== channel.email_address;
    return (
        <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-lg">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader><DialogTitle>{channel ? "Edit channel" : "Connect a channel"}</DialogTitle><DialogDescription>{SupportChannelTypeDescriptionOptions[type]}</DialogDescription></DialogHeader>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField control={form.control} name="type" render={({ field }) => (
                                <FormItem><FormLabel>Type</FormLabel>
                                    <Select value={field.value} onValueChange={field.onChange} disabled={!!channel}><FormControl><SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger></FormControl>
                                        <SelectContent>{SupportChannelTypeOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select></FormItem>
                            )} />
                            <FormField control={form.control} name="inbox_id" render={({ field }) => (
                                <FormItem><FormLabel>Inbox</FormLabel>
                                    <Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Inbox"><SelectValue placeholder="Pick an inbox" /></SelectTrigger></FormControl>
                                        <SelectContent>{inboxes.data?.map((i) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>
                            )} />
                        </div>
                        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input placeholder="Support email" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        {type === "EMAIL" && <FormField control={form.control} name="email_address" render={({ field }) => (<FormItem><FormLabel>Inbound address</FormLabel><FormControl><Input type="email" placeholder="support@youragency.com" {...field} /></FormControl><FormDescription>{addressChanged ? "Replies will go out from the new address. The channel shows as Not verified until an email arrives at it." : "Customers write to this address, and replies go out from it."}</FormDescription><FormMessage /></FormItem>)} />}
                        {(type === "WIDGET" || type === "LIVE_CHAT" || type === "API") && <FormField control={form.control} name="allowed_origins" render={({ field }) => (<FormItem><FormLabel>Allowed sites</FormLabel><FormControl><Input placeholder="https://example.com" {...field} /></FormControl><FormDescription>https origins, separated by commas.</FormDescription></FormItem>)} />}
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
                            <Button type="submit" loading={pending}>{channel ? "Save" : "Connect"}</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
