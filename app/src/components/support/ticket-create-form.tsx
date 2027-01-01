import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EntityPicker } from "@/components/ui/entity-picker";
import { memberPickerItem } from "@/components/ui/member-avatar";
import { usePermission } from "@/hooks/use-permission";
import { getApiErrorMessage } from "@/lib/api-error";
import { TicketPriorityFormOptions, TicketTypeFormOptions } from "@/config/constants/dropdowns/support/support.options";
import { useAgents, useCreateTicket, useInboxes, useTicketCategories } from "@/features/support/hooks/use-support";
import type { CreateTicketDto, TicketListItem, TicketPriority, TicketType } from "@/features/support/interfaces/support.interfaces";
import { ticketFormSchema, type TicketFormValues } from "@/features/support/validation-schemas/support.schema";
import { TicketCustomerPicker, TicketProjectPicker } from "./support-pickers";

const NONE = "__none";

export interface TicketCreateDefaults {
    subject?: string;
    description?: string;
    type?: TicketType;
    priority?: TicketPriority;
    /** Project to start from, with its name so the picker shows it before the list loads. */
    project?: { id: string; name: string; code?: string | null } | null;
    /** Handling team (no field in the form): passed through as is. */
    team_id?: string | null;
    /** Customer to start from, with its name so the picker shows it before the list loads. */
    company?: { id: string; name: string } | null;
    /** Requester to start from, e.g. a CRM contact (`contact_id` links the ticket to the contact while the email is unchanged). */
    requester?: { name?: string; email?: string | null; contact_id?: string } | null;
}

/** Body handed to `onSubmit`: POST /support/tickets fields, with no project / team as explicit nulls. */
export type TicketSubmitBody = Omit<CreateTicketDto, "conversation_id" | "project_id" | "team_id"> & { project_id: string | null; team_id?: string | null };

interface TicketCreateFormProps {
    defaults?: TicketCreateDefaults;
    /** Linked to a support conversation: requester and customer come from it, so their fields are hidden. */
    conversationId?: string;
    /** Hide customer and requester (the caller links the ticket to something that provides them). */
    hideRequester?: boolean;
    onCreated?: (ticket: TicketListItem) => void;
    onCancel?: () => void;
    /** Creates the ticket another way (e.g. from a message, so it is linked to it) instead of POST /support/tickets. */
    onSubmit?: (dto: TicketSubmitBody) => Promise<unknown>;
    autoFocus?: boolean;
}

/**
 * Ticket create form (New ticket page and the "Create ticket" dialogs from messages).
 * @perm support.tickets.create · assigning needs support.tickets.assign
 * @api POST /support/tickets (or the caller's `onSubmit`)
 */
export function TicketCreateForm({ defaults, conversationId, hideRequester, onCreated, onCancel, onSubmit, autoFocus = true }: TicketCreateFormProps) {
    const create = useCreateTicket();
    const canAssign = usePermission("support.tickets.assign");
    const inboxes = useInboxes();
    const categories = useTicketCategories();
    const agents = useAgents();
    const [customPending, setCustomPending] = useState(false);
    const [customError, setCustomError] = useState<string | null>(null);
    const pending = create.isPending || customPending;
    const showRequester = !conversationId && !hideRequester;
    const form = useForm<TicketFormValues>({
        resolver: zodResolver(ticketFormSchema),
        defaultValues: {
            subject: defaults?.subject ?? "", description: defaults?.description ?? "", type: defaults?.type ?? "QUESTION", priority: defaults?.priority ?? "NORMAL",
            category_id: NONE, inbox_id: NONE, assignee_membership_id: null, company_id: defaults?.company?.id ?? null, project_id: defaults?.project?.id ?? null,
            requester_email: defaults?.requester?.email ?? "", requester_name: defaults?.requester?.name ?? "",
        },
    });
    const companyId = form.watch("company_id");

    const submit = form.handleSubmit(async (v) => {
        const body = {
            subject: v.subject,
            description: v.description || undefined,
            type: v.type,
            priority: v.priority,
            category_id: v.category_id && v.category_id !== NONE ? v.category_id : undefined,
            inbox_id: v.inbox_id && v.inbox_id !== NONE ? v.inbox_id : undefined,
            assignee_membership_id: v.assignee_membership_id ?? undefined,
            company_id: showRequester ? v.company_id ?? undefined : undefined,
            requester_email: showRequester ? v.requester_email || undefined : undefined,
            requester_name: showRequester ? v.requester_name || undefined : undefined,
        };
        if (onSubmit) {
            setCustomError(null);
            setCustomPending(true);
            try {
                await onSubmit({ ...body, project_id: v.project_id ?? null, ...(defaults?.team_id !== undefined && { team_id: defaults.team_id }) });
            } catch (e) {
                setCustomError(getApiErrorMessage(e));
            } finally {
                setCustomPending(false);
            }
            return;
        }
        const requester = defaults?.requester;
        const requester_contact_id = showRequester && requester?.contact_id && (v.requester_email || "") === (requester.email ?? "") ? requester.contact_id : undefined;
        create.mutate({ ...body, project_id: v.project_id ?? undefined, conversation_id: conversationId, requester_contact_id }, { onSuccess: (t) => onCreated?.(t) });
    });

    const error = customError ?? (create.error ? getApiErrorMessage(create.error) : null);
    return (
        <Form {...form}>
            <form onSubmit={submit} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit(); } }} className="space-y-4">
                <FormField control={form.control} name="subject" render={({ field }) => (
                    <FormItem><FormLabel>Subject</FormLabel><FormControl><Input autoFocus={autoFocus} placeholder="Checkout page returns an error" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="description" render={({ field }) => (
                    <FormItem><FormLabel>Description</FormLabel><FormControl><Textarea rows={6} placeholder="What happened, steps to reproduce, impact…" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField control={form.control} name="type" render={({ field }) => (
                        <FormItem><FormLabel>Type</FormLabel>
                            <Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent>{TicketTypeFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select>
                            <FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="priority" render={({ field }) => (
                        <FormItem><FormLabel>Priority</FormLabel>
                            <Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent>{TicketPriorityFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select>
                            <FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="category_id" render={({ field }) => (
                        <FormItem><FormLabel>Category</FormLabel>
                            <Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent><SelectItem value={NONE}>No category</SelectItem>{categories.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
                            <FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="inbox_id" render={({ field }) => (
                        <FormItem><FormLabel>Inbox</FormLabel>
                            <Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Inbox"><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent><SelectItem value={NONE}>Default inbox</SelectItem>{inboxes.data?.map((i) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent></Select>
                            <FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="assignee_membership_id" render={({ field }) => (
                        <FormItem><FormLabel>Assignee</FormLabel>
                            <EntityPicker items={(agents.data ?? []).map((a) => memberPickerItem(a.id, a.user))} value={field.value ?? null} onChange={field.onChange} noneLabel="Unassigned" placeholder="Unassigned" disabled={!canAssign} ariaLabel="Assignee" />
                            <FormMessage /></FormItem>
                    )} />
                    {showRequester && (
                        <FormField control={form.control} name="company_id" render={({ field }) => (
                            <FormItem><FormLabel>Customer</FormLabel>
                                <TicketCustomerPicker value={field.value ?? null} known={field.value && field.value === defaults?.company?.id ? defaults.company : undefined} onChange={(v) => { field.onChange(v); form.setValue("project_id", null); }} />
                                <FormMessage /></FormItem>
                        )} />
                    )}
                    <FormField control={form.control} name="project_id" render={({ field }) => (
                        <FormItem><FormLabel>Project</FormLabel>
                            <TicketProjectPicker companyId={companyId} value={field.value ?? null} known={field.value && field.value === defaults?.project?.id ? defaults.project : undefined} onChange={field.onChange} />
                            <FormMessage /></FormItem>
                    )} />
                </div>
                {showRequester && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField control={form.control} name="requester_name" render={({ field }) => (
                            <FormItem><FormLabel>Requester name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="requester_email" render={({ field }) => (
                            <FormItem><FormLabel>Requester email</FormLabel><FormControl><Input type="email" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                )}
                {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
                <div className="flex justify-end gap-2 pt-2">
                    {onCancel && <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>Cancel</Button>}
                    <Button type="submit" loading={pending}>Create ticket</Button>
                </div>
            </form>
        </Form>
    );
}
