import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { SupportChannelTypeDescriptionOptions, SupportChannelTypeOptions } from "@/config/constants/dropdowns/support/support.options";
import { useCreateChannel, useInboxes, useUpdateChannel } from "@/features/support/hooks/use-support";
import { channelFormSchema, type ChannelFormValues } from "@/features/support/validation-schemas/support.schema";
import type { SupportChannel } from "@/features/support/interfaces/support.interfaces";
import { useForms } from "@/features/docs/hooks/use-docs";
import { usePermission } from "@/hooks/use-permission";

/**
 * Connect a channel, or edit one (`channel` given): name, inbox, and what the type needs: inbound address (email),
 * allowed sites (widget / live chat), the linked Docs form (form) or the support number (phone).
 * The type cannot change. A new email address must receive an email again before the channel shows as verified.
 * @perm support.inboxes.manage (+ docs.forms.read to pick a form) · @api POST /support/channels · PATCH /support/channels/:id · @audit support_channel.created / .updated
 */
export function ChannelDialog({ channel, open, onOpenChange, onCreated }: { channel?: SupportChannel; open: boolean; onOpenChange: (o: boolean) => void; onCreated?: (c: SupportChannel) => void }) {
    const inboxes = useInboxes(open);
    const create = useCreateChannel();
    const update = useUpdateChannel();
    const pending = create.isPending || update.isPending;
    const form = useForm<ChannelFormValues>({ resolver: zodResolver(channelFormSchema), defaultValues: { inbox_id: "", type: "EMAIL", name: "", email_address: "", allowed_origins: "", form_id: "", phone_number: "" } });
    const type = form.watch("type");
    const canReadForms = usePermission("docs.forms.read");
    const forms = useForms({ limit: 200, order_by: "name", order_direction: "asc" }, open && canReadForms);
    const linkable = (forms.data?.data ?? []).filter((f) => f.status !== "ARCHIVED");
    useEffect(() => {
        if (!open) return;
        form.reset(channel
            ? { inbox_id: channel.inbox_id, type: channel.type, name: channel.name, email_address: channel.email_address ?? "", allowed_origins: channel.allowed_origins.join(", "), form_id: channel.form_id ?? "", phone_number: channel.phone_number ?? "" }
            : { inbox_id: inboxes.data?.find((i) => i.is_default)?.id ?? "", type: "EMAIL", name: "", email_address: "", allowed_origins: "", form_id: "", phone_number: "" });
    }, [open, channel, inboxes.data, form]);
    const submit = form.handleSubmit((v) => {
        const t = channel?.type ?? v.type;
        const dto = {
            inbox_id: v.inbox_id,
            name: v.name,
            ...(t === "EMAIL" && { email_address: v.email_address || undefined }),
            ...((t === "WIDGET" || t === "LIVE_CHAT") && { allowed_origins: (v.allowed_origins ?? "").split(/[\s,]+/).filter(Boolean) }),
            ...(t === "FORM" && { form_id: v.form_id }),
            ...(t === "PHONE" && { phone_number: v.phone_number || null }),
        };
        if (channel) update.mutate({ id: channel.id, ...dto }, { onSuccess: () => onOpenChange(false) });
        else create.mutate({ ...dto, type: v.type }, { onSuccess: (c) => { onOpenChange(false); onCreated?.(c); } });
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
                        {type === "FORM" && <FormField control={form.control} name="form_id" render={({ field }) => (
                            <FormItem><FormLabel>Form</FormLabel>
                                <Select value={field.value || undefined} onValueChange={field.onChange} disabled={!canReadForms}><FormControl><SelectTrigger aria-label="Form"><SelectValue placeholder={canReadForms ? (forms.isLoading ? "Loading forms…" : "Pick a Docs form") : "You can't see Docs forms"} /></SelectTrigger></FormControl>
                                    <SelectContent>{linkable.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}{f.status !== "PUBLISHED" ? ` (${f.status.toLowerCase()})` : ""}</SelectItem>)}</SelectContent></Select>
                                <FormDescription>{canReadForms ? (linkable.length || forms.isLoading ? "Every response opens a conversation in the inbox, with the answers as the first message. Add an Email question so you can reply." : "No forms yet. Create one in Docs → Forms, then come back.") : "Picking a form also needs permission to read Docs forms."}</FormDescription><FormMessage /></FormItem>
                        )} />}
                        {type === "PHONE" && <FormField control={form.control} name="phone_number" render={({ field }) => (<FormItem><FormLabel>Support number (optional)</FormLabel><FormControl><Input type="tel" placeholder="+1 555 010 2000" {...field} /></FormControl><FormDescription>The number customers call. Your team logs each call in the inbox with Log a call.</FormDescription><FormMessage /></FormItem>)} />}
                        {type === "API" && <p className="rounded-md border border-border-soft bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground">After connecting, the channel page shows the endpoint and an example. Your system sends this channel&apos;s id with each new conversation, using an API key.</p>}
                        {(type === "WIDGET" || type === "LIVE_CHAT") && <FormField control={form.control} name="allowed_origins" render={({ field }) => (<FormItem><FormLabel>Allowed sites</FormLabel><FormControl><Input placeholder="https://example.com" {...field} /></FormControl><FormDescription>https origins, separated by commas.</FormDescription></FormItem>)} />}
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
