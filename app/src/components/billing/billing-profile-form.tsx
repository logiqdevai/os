import { useEffect } from "react";
import { Link } from "react-router-dom";
import { CurrencySelect } from "@/components/ui/currency-select";
import { CountrySelect } from "@/components/ui/country-select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { SaveStatus } from "@/components/ui/save-status";
import { useFormAutosave } from "@/hooks/use-autosave";
import { useSessionData } from "@/features/session/hooks/use-session";
import { billingProfileFormSchema, type BillingProfileFormValues } from "@/features/billing/validation-schemas/billing.schema";
import { useBillingProfileSuggestion, useCreateBillingProfile, useUpdateBillingProfile } from "@/features/billing/hooks/use-billing";
import type { BillingProfile } from "@/features/billing/interfaces/billing.interfaces";
import { CompanyPicker } from "./billing-pickers";
import { Routes } from "@/routes/routes";

interface BillingProfileFormProps {
    profile?: BillingProfile | null;
    /** New profile for this CRM company (the company picker is hidden), e.g. from the CRM company page. */
    company?: { id: string; name: string } | null;
    onDone: (p: BillingProfile) => void;
    onCancel?: () => void;
}

/**
 * Create / edit a customer billing profile (company from CRM 02).
 * Create: picking the company fills the fields from its CRM values (GET /finance/billing-profiles/suggest); explicit "Create profile".
 * Edit: every valid change autosaves (optimistic) with a <SaveStatus />; "Done" just closes.
 */
export function BillingProfileForm({ profile, company, onDone, onCancel }: BillingProfileFormProps) {
    const session = useSessionData();
    const create = useCreateBillingProfile();
    const update = useUpdateBillingProfile();
    const defaults = (): BillingProfileFormValues => ({
        company_id: profile?.company_id ?? company?.id ?? "", legal_name: profile?.legal_name ?? "", billing_email: profile?.billing_email ?? "", vat_number: profile?.vat_number ?? "", tax_id: profile?.tax_id ?? "",
        currency: profile?.currency ?? session?.active_organization?.default_currency ?? "EUR", payment_terms_days: String(profile?.payment_terms_days ?? 14), tax_exempt: profile?.tax_exempt ?? false,
        reverse_charge: profile?.reverse_charge ?? false, line1: profile?.billing_address?.line1 ?? "", city: profile?.billing_address?.city ?? "", postal_code: profile?.billing_address?.postal_code ?? "",
        country: profile?.billing_address?.country ?? "", notes: profile?.notes ?? "",
    });
    // Defaults on the first render too, so every input is controlled from the start.
    const form = useForm<BillingProfileFormValues>({ resolver: zodResolver(billingProfileFormSchema), defaultValues: defaults() });
    // Reset only when a different profile is opened, so refetches after an autosave never overwrite what is being typed.
    const profileKey = profile?.id ?? null;
    useEffect(() => {
        form.reset(defaults());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [profileKey, form, session?.active_organization?.default_currency]);
    // New profile: fill the fields from the picked company's CRM values (legal name, e-mail, VAT, currency, address).
    const pickedCompany = form.watch("company_id");
    const suggestion = useBillingProfileSuggestion(pickedCompany || undefined, !profile);
    const existingId = !profile ? suggestion.data?.existing_profile_id ?? null : null;
    useEffect(() => {
        const sg = suggestion.data;
        if (profile || !sg || sg.company_id !== form.getValues("company_id")) return;
        const a = sg.billing_address;
        form.reset({
            ...form.getValues(),
            legal_name: sg.legal_name, billing_email: sg.billing_email ?? "", vat_number: sg.vat_number ?? "", tax_id: sg.tax_id ?? "", currency: sg.currency,
            line1: a?.line1 ?? "", city: a?.city ?? "", postal_code: a?.postal_code ?? "", country: a?.country ?? "",
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [suggestion.data, profile]);
    const pending = create.isPending;
    const toDto = (v: BillingProfileFormValues) => ({
            legal_name: v.legal_name, billing_email: v.billing_email || null, vat_number: v.vat_number || null, tax_id: v.tax_id || null, currency: v.currency.toUpperCase(),
            payment_terms_days: Number(v.payment_terms_days), tax_exempt: v.tax_exempt, reverse_charge: v.reverse_charge, notes: v.notes || null,
            billing_address: v.line1 || v.city || v.country ? { line1: v.line1 || undefined, city: v.city || undefined, postal_code: v.postal_code || undefined, country: v.country ? v.country.toUpperCase() : undefined } : null,
    });
    const autosave = useFormAutosave(form, (v) => update.mutateAsync({ id: profile!.id, ...toDto(v) }), { enabled: !!profile });
    const submit = form.handleSubmit((v) => {
        if (profile) { autosave.flush(); onDone(profile); return; }
        create.mutate({ company_id: v.company_id, ...toDto(v) }, { onSuccess: onDone });
    });
    return (
        <Form {...form}>
            <form onSubmit={submit} className="space-y-4">
                {!profile && !company && (
                    <FormField control={form.control} name="company_id" render={({ field }) => (
                        <FormItem><FormLabel>Company (CRM)</FormLabel><CompanyPicker value={field.value} onChange={(v) => field.onChange(v ?? "")} /><FormMessage /></FormItem>
                    )} />
                )}
                {existingId && (
                    <div role="status" className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-[13px] text-foreground">
                        This company already has a billing profile. <Link to={Routes.billing.customer(existingId)} className="text-info hover:underline">Open it</Link>
                    </div>
                )}
                {!profile && pickedCompany && suggestion.isFetching && <p className="text-xs text-muted-foreground">Filling in the company's details…</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                    <FormField control={form.control} name="legal_name" render={({ field }) => (<FormItem className="sm:col-span-2"><FormLabel>Legal name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                    <FormField control={form.control} name="billing_email" render={({ field }) => (<FormItem><FormLabel>Billing e-mail</FormLabel><FormControl><Input type="email" {...field} /></FormControl><FormMessage /></FormItem>)} />
                    <FormField control={form.control} name="vat_number" render={({ field }) => (<FormItem><FormLabel>VAT number</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                    <FormField control={form.control} name="currency" render={({ field }) => (<FormItem><FormLabel>Currency</FormLabel><FormControl><CurrencySelect value={field.value} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>)} />
                    <FormField control={form.control} name="payment_terms_days" render={({ field }) => (<FormItem><FormLabel>Payment terms (days)</FormLabel><FormControl><Input inputMode="numeric" {...field} /></FormControl><FormMessage /></FormItem>)} />
                    <FormField control={form.control} name="line1" render={({ field }) => (<FormItem className="sm:col-span-2"><FormLabel>Address</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                    <FormField control={form.control} name="postal_code" render={({ field }) => (<FormItem><FormLabel>Postal code</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                    <FormField control={form.control} name="city" render={({ field }) => (<FormItem><FormLabel>City</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                    <FormField control={form.control} name="country" render={({ field }) => (<FormItem><FormLabel>Country</FormLabel><FormControl><CountrySelect value={field.value} onChange={field.onChange} emptyLabel="Not set" /></FormControl></FormItem>)} />
                    <FormField control={form.control} name="tax_id" render={({ field }) => (<FormItem><FormLabel>Tax ID</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                    <FormField control={form.control} name="tax_exempt" render={({ field }) => (<FormItem className="flex items-center justify-between rounded-md border border-border p-3"><FormLabel>Tax exempt</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} />
                    <FormField control={form.control} name="reverse_charge" render={({ field }) => (<FormItem className="flex items-center justify-between rounded-md border border-border p-3"><FormLabel>EU reverse charge</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} />
                </div>
                <FormField control={form.control} name="notes" render={({ field }) => (<FormItem><FormLabel>Internal notes</FormLabel><FormControl><Textarea rows={2} {...field} /></FormControl></FormItem>)} />
                {profile ? (
                    <div className="flex items-center justify-end gap-3">
                        <SaveStatus state={autosave} className="mr-auto" />
                        <Button type="button" variant="outline" onClick={() => { autosave.flush(); onDone(profile); }}>Done</Button>
                    </div>
                ) : (
                    <div className="flex justify-end gap-2">
                        {onCancel && <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>Cancel</Button>}
                        <Button type="submit" loading={pending} disabled={!!existingId}>Create profile</Button>
                    </div>
                )}
            </form>
        </Form>
    );
}
