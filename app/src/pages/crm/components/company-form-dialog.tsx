import { useEffect, useState } from "react";
import { CountrySelect } from "@/components/ui/country-select";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CompanyTypeFormOptions } from "@/config/constants/dropdowns/crm/company-type-form.options";
import { companyFormSchema, type CompanyFormValues } from "@/features/crm/companies/validation-schemas/companies.schema";
import { useCreateCompany, useUpdateCompany } from "@/features/crm/companies/hooks/use-companies";
import type { Company, CompanyType, CreateCompanyDto } from "@/features/crm/companies/interfaces/companies.interfaces";
import { useCrmSettings } from "@/features/crm/settings/hooks/use-crm-settings";
import { usePermission } from "@/hooks/use-permission";
import { getApiErrorMessage } from "@/lib/api-error";
import { MemberSelect } from "@/components/crm/crm-pickers";
import { DuplicateNotice, getDuplicates, type DuplicateMatch } from "./crm-actions";
import { CustomFieldInputs, useCustomFieldValues } from "./custom-fields";
import { IndustrySelect } from "@/components/ui/industry-select";
import { FromLeadField, useFromLead } from "./from-lead-field";
import type { Lead } from "@/features/crm/leads/interfaces/leads.interfaces";
import { Routes } from "@/routes/routes";
import { useSessionData } from "@/features/session/hooks/use-session";

const NONE = "__none";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    company?: Company | null;
    defaultType?: CompanyType;
    /** After create: navigate to the record (default) or hand the id back (pickers). */
    onCreated?: (company: Company) => void;
}

/**
 * New / edit company (app/mockups/modules/02-crm `company-new`).
 * @perm crm.companies.create / update · owner change crm.companies.assign · annual revenue crm.financials.read
 * @api POST /crm/companies · PATCH /crm/companies/:id (409 possible_duplicates → "Create anyway")
 */
export function CompanyFormDialog({ open, onOpenChange, company, defaultType = "PROSPECT", onCreated }: Props) {
    const navigate = useNavigate();
    // Errors are shown in the dialog (duplicates notice / message), not toasted.
    const create = useCreateCompany({ errorToast: false });
    const update = useUpdateCompany({ errorToast: false });
    const settings = useCrmSettings(false, open);
    const canMoney = usePermission("crm.financials.read");
    const canAssign = usePermission("crm.companies.assign");
    const orgCountry = useSessionData()?.active_organization?.country ?? "";
    const [duplicates, setDuplicates] = useState<DuplicateMatch[] | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<CompanyFormValues>({ resolver: zodResolver(companyFormSchema), defaultValues: { name: "", type: defaultType } });
    const cf = useCustomFieldValues("CRM_COMPANY", open, company);
    const fromLead = useFromLead(open);
    /** Prefill from the picked lead: only fields the lead has, the rest stays as typed. */
    const pickLead = (lead: Lead | null) => {
        fromLead.setLead(lead);
        if (!lead) return;
        const set = (k: keyof CompanyFormValues, v: string | null | undefined) => { if (v) form.setValue(k, v, { shouldDirty: true }); };
        set("name", lead.company_name ?? lead.name);
        set("website", lead.website);
        set("email", lead.email);
        set("phone", lead.phone);
        set("country", lead.country);
        set("industry", lead.industry);
        set("company_size", lead.estimated_company_size);
        set("lead_source_id", lead.lead_source_id);
        if (canAssign) set("owner_membership_id", lead.owner_membership_id);
        set("description", lead.description);
    };

    useEffect(() => {
        if (!open) return;
        setDuplicates(null);
        setFormError(null);
        form.reset({
            name: company?.name ?? "",
            type: company?.type ?? defaultType,
            website: company?.website ?? "",
            email: company?.email ?? "",
            phone: company?.phone ?? "",
            industry: company?.industry ?? "",
            company_size: company?.company_size ?? "",
            // New companies start in the organization's country.
            country: company ? company.country ?? "" : orgCountry,
            vat_number: company?.vat_number ?? "",
            lifecycle_stage_id: company?.lifecycle_stage_id ?? undefined,
            lead_source_id: company?.lead_source_id ?? undefined,
            owner_membership_id: company?.owner_membership_id ?? undefined,
            annual_revenue: company?.annual_revenue != null ? String(Number(company.annual_revenue)) : "",
            description: company?.description ?? "",
        });
    }, [open, company, defaultType, form, orgCountry]);

    const pending = create.isPending || update.isPending;

    const save = (allow_duplicate: boolean) =>
        form.handleSubmit((v) => {
            if (!cf.validate()) return;
            const dto: CreateCompanyDto = {
                name: v.name,
                type: v.type,
                website: v.website || undefined,
                email: v.email || undefined,
                phone: v.phone || undefined,
                industry: v.industry || undefined,
                company_size: v.company_size || undefined,
                // "" clears the country of an existing company.
                country: v.country ? v.country.toUpperCase() : company?.country ? "" : undefined,
                vat_number: v.vat_number || undefined,
                lifecycle_stage_id: v.lifecycle_stage_id || undefined,
                lead_source_id: v.lead_source_id || undefined,
                owner_membership_id: canAssign ? v.owner_membership_id || undefined : undefined,
                annual_revenue: canMoney && v.annual_revenue ? Number(v.annual_revenue) : undefined,
                description: v.description || undefined,
                custom_fields: cf.payload(),
            };
            setFormError(null);
            const onError = (e: unknown) => {
                const dups = getDuplicates(e);
                if (dups) setDuplicates(dups);
                else setFormError(getApiErrorMessage(e));
            };
            if (company) {
                update.mutate({ id: company.id, ...dto }, { onSuccess: () => onOpenChange(false), onError });
            } else {
                create.mutate({ ...dto, allow_duplicate }, {
                    onSuccess: (c) => {
                        fromLead.link("company_id", c.id);
                        onOpenChange(false);
                        if (onCreated) onCreated(c);
                        else navigate(Routes.crm.company(c.id));
                    },
                    onError,
                });
            }
        })();

    return (
        <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
                <Form {...form}>
                    <form onSubmit={(e) => { e.preventDefault(); save(false); }} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>{company ? "Edit company" : "New company"}</DialogTitle>
                            <DialogDescription>Prospects, customers, partners and vendors share one company record.</DialogDescription>
                        </DialogHeader>
                        {!company && fromLead.canRead && <FromLeadField lead={fromLead.lead} onPick={pickLead} description="Fills in the company from the lead and links the lead to the new company." />}
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField control={form.control} name="name" render={({ field }) => (
                                <FormItem className="sm:col-span-2"><FormLabel>Name</FormLabel><FormControl><Input autoFocus placeholder="Acme Digital" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="type" render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Type</FormLabel>
                                    <Select value={field.value} onValueChange={field.onChange}>
                                        <FormControl><SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger></FormControl>
                                        <SelectContent>{CompanyTypeFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )} />
                            <FormField control={form.control} name="lifecycle_stage_id" render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Lifecycle stage</FormLabel>
                                    <Select value={field.value ?? NONE} onValueChange={(v) => field.onChange(v === NONE ? undefined : v)}>
                                        <FormControl><SelectTrigger aria-label="Lifecycle stage"><SelectValue /></SelectTrigger></FormControl>
                                        <SelectContent>
                                            <SelectItem value={NONE}>Default</SelectItem>
                                            {settings.data?.lifecycle_stages.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </FormItem>
                            )} />
                            <FormField control={form.control} name="website" render={({ field }) => (
                                <FormItem><FormLabel>Website</FormLabel><FormControl><Input placeholder="acme.com" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="email" render={({ field }) => (
                                <FormItem><FormLabel>Email</FormLabel><FormControl><Input type="email" placeholder="hello@acme.com" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="phone" render={({ field }) => (
                                <FormItem><FormLabel>Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="industry" render={({ field }) => (
                                <FormItem><FormLabel>Industry</FormLabel><FormControl><IndustrySelect value={field.value} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>
                            )} />
                            {/* Country and VAT number share a row of the form grid (each a full cell). */}
                            <FormField control={form.control} name="country" render={({ field }) => (
                                <FormItem><FormLabel>Country</FormLabel><FormControl><CountrySelect value={field.value} onChange={field.onChange} emptyLabel="Not set" /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="vat_number" render={({ field }) => (
                                <FormItem><FormLabel>VAT number</FormLabel><FormControl><Input placeholder="EL123456789" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="company_size" render={({ field }) => (
                                <FormItem><FormLabel>Company size</FormLabel><FormControl><Input placeholder="11-50" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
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
                            {canAssign && (
                                <FormField control={form.control} name="owner_membership_id" render={({ field }) => (
                                    <FormItem><FormLabel>Owner</FormLabel><MemberSelect value={field.value} onChange={field.onChange} allowNone={!!company} /></FormItem>
                                )} />
                            )}
                            {canMoney && (
                                <FormField control={form.control} name="annual_revenue" render={({ field }) => (
                                    <FormItem><FormLabel>Annual revenue</FormLabel><FormControl><Input inputMode="decimal" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
                                )} />
                            )}
                            <FormField control={form.control} name="description" render={({ field }) => (
                                <FormItem className="sm:col-span-2"><FormLabel>Description</FormLabel><FormControl><Textarea rows={3} {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <CustomFieldInputs state={cf} disabled={pending} />
                        </div>
                        {formError && <p role="alert" className="text-[13px] text-danger">{formError}</p>}
                        {duplicates && <DuplicateNotice matches={duplicates} hrefOf={Routes.crm.company} />}
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
                            {duplicates && !company && <Button type="button" variant="outline" loading={pending} onClick={() => save(true)}>Create anyway</Button>}
                            <Button type="submit" loading={pending}>{company ? "Save changes" : "Create company"}</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
