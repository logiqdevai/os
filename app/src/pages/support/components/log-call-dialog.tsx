import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { usePermission } from "@/hooks/use-permission";
import { useChannels, useLogCall, useLogCallConversation } from "@/features/support/hooks/use-support";
import type { ConversationDetail } from "@/features/support/interfaces/support.interfaces";
import { CallDirectionOptions } from "@/config/constants/dropdowns/support/support.options";
import { ContactPicker } from "@/pages/crm/components/crm-pickers";

const PHONE = /^\+?[0-9 ()./-]{3,40}$/;

const schema = z.object({
    channel_id: z.string().optional(),
    direction: z.enum(["INBOUND", "OUTBOUND"]),
    minutes: z.string().trim().refine((v) => v === "" || (/^\d+(\.\d+)?$/.test(v) && Number(v) <= 1440), "Enter minutes, up to 1440").optional(),
    notes: z.string().trim().min(1, "Write what the call was about").max(20000),
    subject: z.string().trim().max(300).optional(),
    contact_id: z.string().optional(),
    customer_name: z.string().trim().max(200).optional(),
    customer_phone: z.union([z.literal(""), z.string().trim().regex(PHONE, "Enter a phone number like +1 555 010 2000")]).optional(),
    customer_email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).optional(),
});
type Values = z.infer<typeof schema>;


/**
 * Log a phone call (13 §1, PHONE channels). Without `conversation`: a new conversation on a phone channel (caller from a
 * CRM contact or typed). With `conversation`: another call on it. The notes stay in the conversation; nothing is sent.
 * @perm new support.conversations.create · on a conversation support.conversations.reply · caller lookup crm.contacts.read
 * @api POST /support/conversations/calls · POST /support/conversations/:id/calls · @mcp support_calls_log_new, support_calls_log
 * @audit support_call.logged
 */
export function LogCallDialog({ open, onOpenChange, conversation, channelId, onLogged }: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    conversation?: Pick<ConversationDetail, "id" | "customer_name" | "customer_phone">;
    channelId?: string;
    onLogged?: (conversationId: string) => void;
}) {
    const isNew = !conversation;
    const channels = useChannels(open && isNew);
    const phoneChannels = (channels.data ?? []).filter((c) => c.type === "PHONE" && c.is_active);
    const canContacts = usePermission("crm.contacts.read");
    const create = useLogCallConversation();
    const log = useLogCall();
    const pending = create.isPending || log.isPending;
    const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { direction: "INBOUND", minutes: "", notes: "" } });
    useEffect(() => {
        if (open) form.reset({ channel_id: channelId ?? "", direction: "INBOUND", minutes: "", notes: "", subject: "", contact_id: "", customer_name: "", customer_phone: "", customer_email: "" });
    }, [open, channelId, form]);
    useEffect(() => {
        // One phone channel: use it without asking.
        if (open && isNew && !form.getValues("channel_id") && phoneChannels.length === 1) form.setValue("channel_id", phoneChannels[0].id);
    }, [open, isNew, phoneChannels, form]);
    const direction = form.watch("direction");
    const contactId = form.watch("contact_id");

    const submit = form.handleSubmit((v) => {
        const duration_seconds = v.minutes ? Math.round(Number(v.minutes) * 60) : undefined;
        const call = { direction: v.direction, duration_seconds, notes: v.notes };
        if (conversation) {
            log.mutate({ id: conversation.id, ...call }, { onSuccess: () => { onOpenChange(false); onLogged?.(conversation.id); } });
            return;
        }
        if (!v.channel_id) { form.setError("channel_id", { message: "Pick the phone channel" }); return; }
        create.mutate(
            { ...call, channel_id: v.channel_id, subject: v.subject || undefined, contact_id: v.contact_id || undefined, customer_name: v.customer_name || undefined, customer_phone: v.customer_phone || undefined, customer_email: v.customer_email || undefined },
            { onSuccess: (c) => { onOpenChange(false); onLogged?.(c.id); } },
        );
    });

    return (
        <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-lg">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>Log a call</DialogTitle>
                            <DialogDescription>
                                {conversation ? `Add a call with ${conversation.customer_name ?? conversation.customer_phone ?? "this customer"} to the conversation.` : "Record a phone call as a conversation, so the whole team sees it."} The notes are never sent to the customer.
                            </DialogDescription>
                        </DialogHeader>
                        {isNew && phoneChannels.length !== 1 && (
                            <FormField control={form.control} name="channel_id" render={({ field }) => (
                                <FormItem><FormLabel>Phone channel</FormLabel>
                                    <Select value={field.value || undefined} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Phone channel"><SelectValue placeholder={channels.isLoading ? "Loading…" : phoneChannels.length ? "Pick a phone channel" : "No phone channel connected"} /></SelectTrigger></FormControl>
                                        <SelectContent>{phoneChannels.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}{c.phone_number ? ` · ${c.phone_number}` : ""}</SelectItem>)}</SelectContent></Select>
                                    {!channels.isLoading && !phoneChannels.length && <FormDescription>Connect a Phone channel in Inboxes &amp; channels first.</FormDescription>}
                                    <FormMessage /></FormItem>
                            )} />
                        )}
                        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
                            <FormField control={form.control} name="direction" render={({ field }) => (
                                <FormItem><FormLabel>Call</FormLabel>
                                    <Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Call direction"><SelectValue /></SelectTrigger></FormControl>
                                        <SelectContent>{CallDirectionOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select></FormItem>
                            )} />
                            <FormField control={form.control} name="minutes" render={({ field }) => (<FormItem><FormLabel>Minutes</FormLabel><FormControl><Input type="number" inputMode="decimal" min={0} step="any" placeholder="5" {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>)} />
                        </div>
                        {isNew && (
                            <>
                                {canContacts && (
                                    <FormField control={form.control} name="contact_id" render={({ field }) => (
                                        <FormItem><FormLabel>{direction === "INBOUND" ? "Caller" : "Person called"} (CRM contact)</FormLabel>
                                            <FormControl><ContactPicker value={field.value || undefined} onChange={(id) => field.onChange(id ?? "")} placeholder="Find a contact (optional)" /></FormControl>
                                            <FormDescription>Fills in their name, email and phone.</FormDescription></FormItem>
                                    )} />
                                )}
                                {!contactId && (
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <FormField control={form.control} name="customer_name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input placeholder="Jane Smith" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="customer_phone" render={({ field }) => (<FormItem><FormLabel>Phone</FormLabel><FormControl><Input type="tel" placeholder="+1 555 010 2000" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="customer_email" render={({ field }) => (<FormItem className="sm:col-span-2"><FormLabel>Email (optional)</FormLabel><FormControl><Input type="email" placeholder="jane@client.com" {...field} /></FormControl><FormDescription>With an email, your replies in the conversation reach them by email.</FormDescription><FormMessage /></FormItem>)} />
                                    </div>
                                )}
                                <FormField control={form.control} name="subject" render={({ field }) => (<FormItem><FormLabel>Subject (optional)</FormLabel><FormControl><Input placeholder="Billing question" {...field} /></FormControl></FormItem>)} />
                            </>
                        )}
                        <FormField control={form.control} name="notes" render={({ field }) => (<FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea rows={5} placeholder="What was discussed, what was agreed, next steps…" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
                            <Button type="submit" loading={pending}>Log call</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
