import { useEffect, useRef, useState } from "react";
import { CurrencySelect } from "@/components/ui/currency-select";
import { LanguageSelect } from "@/components/ui/language-select";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Page, PageHeader } from "@/components/ui/page";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSessionData } from "@/features/session/hooks/use-session";
import { useCreateProposal, useProposalTemplates } from "@/features/proposals/hooks/use-proposals";
import { proposalFormSchema, type ProposalFormValues } from "@/features/proposals/validation-schemas/proposals.schema";
import { usePermission } from "@/hooks/use-permission";
import { useDeal } from "@/features/crm/deals/hooks/use-deals";
import { contactName } from "@/features/crm/common/interfaces/crm-common.interfaces";
import { LookupPicker } from "@/pages/proposals/components/lookup-picker";
import { DealLinesPreview } from "./components/deal-lines-preview";
import { canCopyDealLines } from "./utils/deal-lines.utils";
import { Routes } from "@/routes/routes";

const NONE = "__none";

/**
 * /proposals/new?deal=<id>&company=<id>&project=<id> — create a draft; the number is allocated by the API, totals are server-side.
 * With `deal` (the deal page's "Create proposal"), the deal fills title, customer, primary contact and currency once it loads.
 * The selected deal's line items are previewed and copied into the first version by the API (copy_deal_line_items).
 * @perm proposals.proposals.create · other owner needs proposals.proposals.update · deal prefill crm.deals.read · copying deal lines crm.financials.read
 * @api POST /proposals · GET /proposal-templates · GET /proposals/lookups · GET /crm/deals/:id
 */
export default function NewProposalPage() {
    const navigate = useNavigate();
    const [sp] = useSearchParams();
    const session = useSessionData();
    const canAssign = usePermission("proposals.proposals.update");
    const templates = useProposalTemplates({ limit: 100 });
    const create = useCreateProposal();
    const dealId = sp.get("deal");
    const canDeals = usePermission("crm.deals.read");
    const canFinancials = usePermission("crm.financials.read");
    const [copyDealLines, setCopyDealLines] = useState(true);
    const prefilled = useRef(false);
    const form = useForm<ProposalFormValues>({
        resolver: zodResolver(proposalFormSchema),
        defaultValues: {
            title: "",
            company_id: sp.get("company"),
            contact_id: sp.get("contact"),
            deal_id: dealId,
            project_id: sp.get("project"),
            owner_membership_id: session?.active_organization?.membership_id ?? null,
            branch_id: NONE,
            template_id: NONE,
            currency: session?.active_organization?.default_currency ?? "EUR",
            language: "en",
            requires_contract: false,
        },
    });
    const companyId = form.watch("company_id");
    const selectedDealId = form.watch("deal_id");
    const currency = form.watch("currency");
    const deal = useDeal(selectedDealId && canDeals ? selectedDealId : undefined);
    const selectedDeal = selectedDealId && deal.data?.id === selectedDealId ? deal.data : null;
    const fromDeal = dealId && selectedDeal?.id === dealId ? selectedDeal : null;
    // What is previewed is what gets copied: the API copies only when this is true.
    const copiesDealLines = copyDealLines && canCopyDealLines(selectedDeal, currency, canFinancials);

    // Deal values fill the empty fields once; anything typed before the deal loaded wins.
    useEffect(() => {
        if (!fromDeal || prefilled.current) return;
        prefilled.current = true;
        if (!form.getValues("title")) form.setValue("title", fromDeal.name);
        if (fromDeal.company_id && !form.getValues("company_id")) form.setValue("company_id", fromDeal.company_id);
        if (fromDeal.primary_contact_id && !form.getValues("contact_id")) form.setValue("contact_id", fromDeal.primary_contact_id);
        if (fromDeal.currency) form.setValue("currency", fromDeal.currency);
    }, [fromDeal, form]);

    // Preselect the organization default template.
    useEffect(() => {
        const def = templates.data?.data.find((t) => t.is_default);
        if (def && form.getValues("template_id") === NONE) form.setValue("template_id", def.id);
    }, [templates.data, form]);

    const submit = form.handleSubmit((v) =>
        create.mutate(
            {
                title: v.title,
                company_id: v.company_id ?? null,
                contact_id: v.contact_id ?? null,
                deal_id: v.deal_id ?? null,
                project_id: v.project_id ?? null,
                owner_membership_id: v.owner_membership_id ?? null,
                branch_id: v.branch_id && v.branch_id !== NONE ? v.branch_id : null,
                template_id: v.template_id && v.template_id !== NONE ? v.template_id : null,
                currency: v.currency,
                language: v.language,
                requires_contract: v.requires_contract,
                ...(v.deal_id ? { copy_deal_line_items: copiesDealLines } : {}),
            },
            { onSuccess: (p) => navigate(Routes.proposals.proposal(p.id)) } // the editor opens; failures toast globally
        )
    );

    return (
        <Page width="narrow">
            <PageHeader back={fromDeal ? { to: Routes.crm.deal(fromDeal.id), label: fromDeal.name } : { to: Routes.proposals.root, label: "Proposals" }} title="New proposal" description="Create a draft. The number is assigned when you save; you add content and pricing in the editor." />
            <Form {...form}>
                <form onSubmit={submit} className="space-y-5 rounded-lg border border-border bg-card p-4 md:p-5">
                    <FormField control={form.control} name="title" render={({ field }) => (
                        <FormItem>
                            <FormLabel>Title</FormLabel>
                            <FormControl><Input autoFocus placeholder="Website redesign and care plan" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField control={form.control} name="company_id" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Customer</FormLabel>
                                <LookupPicker kind="companies" ariaLabel="Customer" value={field.value} valueLabel={field.value && field.value === fromDeal?.company?.id ? fromDeal.company.name : undefined} placeholder="Choose a company" onChange={(id, o) => {
                                    field.onChange(id);
                                    form.setValue("contact_id", null);
                                    if (o?.currency) form.setValue("currency", o.currency);
                                }} />
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="contact_id" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Primary contact</FormLabel>
                                <LookupPicker kind="contacts" ariaLabel="Primary contact" value={field.value} valueLabel={field.value && field.value === fromDeal?.primary_contact?.id ? contactName(fromDeal.primary_contact) : undefined} companyId={companyId} placeholder="Who receives it" onChange={(id) => field.onChange(id)} />
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="deal_id" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Deal</FormLabel>
                                <LookupPicker kind="deals" ariaLabel="Deal" value={field.value} valueLabel={field.value && field.value === fromDeal?.id ? fromDeal.name : undefined} companyId={companyId} placeholder="Optional" onChange={(id, o) => {
                                    field.onChange(id);
                                    if (o?.company_id && !form.getValues("company_id")) form.setValue("company_id", o.company_id);
                                    if (o?.currency) form.setValue("currency", o.currency);
                                    if (o?.name && !form.getValues("title")) form.setValue("title", o.name);
                                }} />
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="project_id" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Linked project</FormLabel>
                                <LookupPicker kind="projects" ariaLabel="Linked project" value={field.value} companyId={companyId} placeholder="None (new work)" onChange={(id) => field.onChange(id)} />
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="owner_membership_id" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Owner</FormLabel>
                                <LookupPicker kind="members" ariaLabel="Owner" value={field.value} clearable={false} disabled={!canAssign} valueLabel={field.value === session?.active_organization?.membership_id ? "You" : undefined} onChange={(id) => field.onChange(id)} />
                                {!canAssign && <FormDescription>Assigning another owner needs edit rights.</FormDescription>}
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="branch_id" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Branch</FormLabel>
                                <Select value={field.value} onValueChange={field.onChange}>
                                    <FormControl><SelectTrigger aria-label="Branch"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent>
                                        <SelectItem value={NONE}>Whole organization</SelectItem>
                                        {session?.branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </FormItem>
                        )} />
                    </div>
                    {selectedDeal && <DealLinesPreview deal={selectedDeal} currency={currency} canFinancials={canFinancials} copy={copyDealLines} onCopyChange={setCopyDealLines} />}
                    <div className="grid gap-4 sm:grid-cols-3">
                        <FormField control={form.control} name="template_id" render={({ field }) => (
                            <FormItem className="sm:col-span-3">
                                <FormLabel>Template</FormLabel>
                                <Select value={field.value} onValueChange={field.onChange}>
                                    <FormControl><SelectTrigger aria-label="Template"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent>
                                        <SelectItem value={NONE}>Standard sections</SelectItem>
                                        {templates.data?.data.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}{t.is_default ? " · default" : ""}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <FormDescription>Copies the template sections, payment terms and validity. Later template edits never change this proposal.</FormDescription>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="currency" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Currency</FormLabel>
                                <FormControl><CurrencySelect value={field.value} onChange={field.onChange} /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="language" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Language</FormLabel>
                                <FormControl><LanguageSelect value={field.value} onChange={field.onChange} /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="requires_contract" render={({ field }) => (
                            <FormItem className="flex flex-col justify-end">
                                <div className="flex h-9 items-center justify-between gap-2 rounded-md border border-border px-3">
                                    <FormLabel className="m-0 text-[13px] font-normal">Needs a contract</FormLabel>
                                    <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                                </div>
                            </FormItem>
                        )} />
                    </div>
                    <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
                        <Button type="button" variant="ghost" onClick={() => navigate(Routes.proposals.root)} disabled={create.isPending}>Cancel</Button>
                        <Button type="submit" loading={create.isPending}>Create and open editor</Button>
                    </div>
                </form>
            </Form>
        </Page>
    );
}
