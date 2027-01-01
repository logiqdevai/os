import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { leadFormSchema, type LeadFormValues } from "@/features/crm/leads/validation-schemas/leads.schema";
import { useCreateLead, useUpdateLead } from "@/features/crm/leads/hooks/use-leads";
import type { CreateLeadDto, Lead } from "@/features/crm/leads/interfaces/leads.interfaces";
import { useCrmSettings } from "@/features/crm/settings/hooks/use-crm-settings";
import { usePermission } from "@/hooks/use-permission";
import { getApiErrorMessage } from "@/lib/api-error";
import { CustomFieldInputs, useCustomFieldValues } from "./custom-fields";
import { MemberSelect } from "@/components/crm/crm-pickers";
import { DuplicateNotice, getDuplicates, type DuplicateMatch } from "./crm-actions";
import { IndustrySelect } from "@/components/ui/industry-select";
import { CountrySelect } from "@/components/ui/country-select";
import { useSessionData } from "@/features/session/hooks/use-session";
import { Routes } from "@/routes/routes";

const NONE = "__none";

/**
 * New / edit lead (mockup `lead-new`).
 * @perm crm.leads.create / update · owner crm.leads.assign · estimated value crm.financials.read
 * @api POST /crm/leads · PATCH /crm/leads/:id (409 possible_duplicates on the same email)
 */
export function LeadFormDialog({ open, onOpenChange, lead }: { open: boolean; onOpenChange: (o: boolean) => void; lead?: Lead | null }) {
    const navigate = useNavigate();
    // Errors are shown in the dialog (duplicates notice / message), not toasted.
    const create = useCreateLead({ errorToast: false });
    const update = useUpdateLead({ errorToast: false });
    const settings = useCrmSettings(false, open);
    const orgCountry = useSessionData()?.active_organization?.country ?? "";
    const canMoney = usePermission("crm.financials.read");
    const canAssign = usePermission("crm.leads.assign");
    const [duplicates, setDuplicates] = useState<DuplicateMatch[] | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<LeadFormValues>({ resolver: zodResolver(leadFormSchema), defaultValues: { name: "" } });
    const cf = useCustomFieldValues("CRM_LEAD", open, lead);
    const statuses = settings.data?.lead_statuses.filter((s) => !s.is_converted && !s.is_lost) ?? [];

    useEffect(() => {
        if (!open) return;
        setDuplicates(null);
        setFormError(null);
        form.reset({
            name: lead?.name ?? "",
            company_name: lead?.company_name ?? "",
            contact_name: lead?.contact_name ?? "",
            email: lead?.email ?? "",
            phone: lead?.phone ?? "",
            website: lead?.website ?? "",
            // New leads start in the organization's country.
            country: lead ? lead.country ?? "" : orgCountry,
            industry: lead?.industry ?? "",
            estimated_value: lead?.estimated_value != null ? String(Number(lead.estimated_value)) : "",
            status_id: lead?.status_id ?? undefined,
            lead_source_id: lead?.lead_source_id ?? undefined,
            owner_membership_id: lead?.owner_membership_id ?? undefined,
            manual_score: lead?.manual_score != null ? String(lead.manual_score) : "",
            description: lead?.description ?? "",
        });
    }, [open, lead, form, orgCountry]);

    const pending = create.isPending || update.isPending;
    const editingClosedStatus = !!lead?.status && (lead.status.is_converted || lead.status.is_lost);

    const save = (allow_duplicate: boolean) =>
        form.handleSubmit((v) => {
            if (!cf.validate()) return;
            const dto: CreateLeadDto = {
                name: v.name,
                company_name: v.company_name || undefined,
                contact_name: v.contact_name || undefined,
                email: v.email || undefined,
                phone: v.phone || undefined,
                website: v.website || undefined,
                // "" clears the country of an existing lead.
                country: v.country ? v.country : lead?.country ? "" : undefined,
                industry: v.industry || undefined,
                estimated_value: canMoney && v.estimated_value ? Number(v.estimated_value) : undefined,
                status_id: editingClosedStatus ? undefined : v.status_id || undefined,
                lead_source_id: v.lead_source_id || undefined,
                owner_membership_id: canAssign ? v.owner_membership_id || undefined : undefined,
                manual_score: v.manual_score ? Number(v.manual_score) : undefined,
                description: v.description || undefined,
                custom_fields: cf.payload(),
            };
            setFormError(null);
            const onError = (e: unknown) => {
                const dups = getDuplicates(e);
                if (dups) setDuplicates(dups);
                else setFormError(getApiErrorMessage(e));
            };
            if (lead) update.mutate({ id: lead.id, ...dto }, { onSuccess: () => onOpenChange(false), onError });
            else create.mutate({ ...dto, allow_duplicate }, { onSuccess: (l) => { onOpenChange(false); navigate(Routes.crm.lead(l.id)); }, onError });
        })();

    return (
        <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
                <Form {...form}>
                    <form onSubmit={(e) => { e.preventDefault(); save(false); }} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>{lead ? "Edit lead" : "New lead"}</DialogTitle>
                            <DialogDescription>Capture the opportunity now; convert it to a company, contact and deal once it qualifies.</DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField control={form.control} name="name" render={({ field }) => (
                                <FormItem className="sm:col-span-2"><FormLabel>Lead</FormLabel><FormControl><Input autoFocus placeholder="Website rebuild for Nova Hotels" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="company_name" render={({ field }) => (
                                <FormItem><FormLabel>Company</FormLabel><FormControl><Input placeholder="Nova Hotels" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="contact_name" render={({ field }) => (
                                <FormItem>
                                    <div className="flex items-center justify-between gap-2">
                                        <FormLabel>Contact person</FormLabel>
                                        {/* The lead is often the person: copy the lead's name into the contact person. */}
                                        <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" disabled={!form.watch("name")?.trim()} onClick={() => form.setValue("contact_name", form.getValues("name").trim(), { shouldDirty: true, shouldValidate: true })}>
                                            Same as lead
                                        </Button>
                                    </div>
                                    <FormControl><Input placeholder="Eleni Papadopoulou" {...field} /></FormControl><FormMessage />
                                </FormItem>
                            )} />
                            <FormField control={form.control} name="email" render={({ field }) => (
                                <FormItem><FormLabel>Email</FormLabel><FormControl><Input type="email" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="phone" render={({ field }) => (
                                <FormItem><FormLabel>Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="website" render={({ field }) => (
                                <FormItem><FormLabel>Website</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="country" render={({ field }) => (
                                <FormItem><FormLabel>Country</FormLabel><FormControl><CountrySelect value={field.value} onChange={field.onChange} emptyLabel="Not set" /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="industry" render={({ field }) => (
                                <FormItem><FormLabel>Industry</FormLabel><FormControl><IndustrySelect value={field.value} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>
                            )} />
                            {!editingClosedStatus && (
                                <FormField control={form.control} name="status_id" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Status</FormLabel>
                                        <Select value={field.value ?? NONE} onValueChange={(v) => field.onChange(v === NONE ? undefined : v)}>
                                            <FormControl><SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger></FormControl>
                                            <SelectContent>
                                                <SelectItem value={NONE}>Default</SelectItem>
                                                {statuses.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </FormItem>
                                )} />
                            )}
                            <FormField control={form.control} name="lead_source_id" render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Source</FormLabel>
                                    <Select value={field.value ?? NONE} onValueChange={(v) => field.onChange(v === NONE ? undefined : v)}>
                                        <FormControl><SelectTrigger aria-label="Source"><SelectValue /></SelectTrigger></FormControl>
                                        <SelectContent>
                                            <SelectItem value={NONE}>None</SelectItem>
                                            {settings.data?.lead_sources.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </FormItem>
                            )} />
                            {canMoney && (
                                <FormField control={form.control} name="estimated_value" render={({ field }) => (
                                    <FormItem><FormLabel>Estimated value</FormLabel><FormControl><Input inputMode="decimal" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
                                )} />
                            )}
                            <FormField control={form.control} name="manual_score" render={({ field }) => (
                                <FormItem><FormLabel>Score (0–100)</FormLabel><FormControl><Input inputMode="numeric" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            {canAssign && (
                                <FormField control={form.control} name="owner_membership_id" render={({ field }) => (
                                    <FormItem><FormLabel>Owner</FormLabel><MemberSelect value={field.value} onChange={field.onChange} allowNone={!!lead} /></FormItem>
                                )} />
                            )}
                            <FormField control={form.control} name="description" render={({ field }) => (
                                <FormItem className="sm:col-span-2"><FormLabel>Description</FormLabel><FormControl><Textarea rows={3} {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <CustomFieldInputs state={cf} disabled={pending} />
                        </div>
                        {formError && <p role="alert" className="text-[13px] text-danger">{formError}</p>}
                        {duplicates && <DuplicateNotice matches={duplicates} hrefOf={Routes.crm.lead} />}
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
                            {duplicates && !lead && <Button type="button" variant="outline" loading={pending} onClick={() => save(true)}>Create anyway</Button>}
                            <Button type="submit" loading={pending}>{lead ? "Save changes" : "Create lead"}</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
