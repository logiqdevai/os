import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, FileSignature, FileStack, Sparkles, X } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { useCreateProject, useProjectTemplates } from "@/features/projects/hooks/use-projects";
import { useDeal } from "@/features/crm/deals/hooks/use-deals";
import { useContract } from "@/features/contracts/hooks/use-contracts";
import { Button } from "@/components/ui/button";
import { usePermission } from "@/hooks/use-permission";
import { cn } from "@/lib/utils";
import { ProjectForm } from "@/pages/projects/components/project-form";
import { DealPicker } from "@/pages/projects/components/project-pickers";
import { Routes } from "@/routes/routes";

/**
 * /projects/new?template=&customer=&deal=&contract= — create a project, optionally from a template, a CRM deal and / or a contract.
 * Picking a deal prefills name, customer, project manager, budget (deal value) and description; the deal is linked to
 * the new project (CrmDeal.project_id). `contract` (the contract page's "Create project") prefills name, customer and
 * budget (contract total value, which wins over the deal value) and links the contract as the primary project.
 * @perm projects.projects.create · budget fields projects.projects.manage_budgets (+ finance.read for money) · deal picker crm.deals.read · contract contracts.contracts.update
 * @api GET /project-templates · GET /crm/deals · GET /crm/deals/:id · GET /contracts/:id · POST /projects (deal_id, contract_id)
 * @audit project created (with template version)
 */
export default function NewProjectPage() {
    const navigate = useNavigate();
    const [sp, setSp] = useSearchParams();
    const templateId = sp.get("template");
    const dealId = sp.get("deal");
    const canDeals = usePermission("crm.deals.read");
    const deal = useDeal(dealId && canDeals ? dealId : undefined);
    const fromDeal = dealId && deal.data?.id === dealId ? deal.data : null;
    const contractId = sp.get("contract");
    const canContracts = usePermission("contracts.contracts.update");
    const contract = useContract(contractId && canContracts ? contractId : undefined);
    const fromContract = contractId && contract.data?.id === contractId ? contract.data : null;
    const templates = useProjectTemplates();
    const create = useCreateProject();
    const chosen = templates.data?.find((t) => t.id === templateId) ?? null;
    const structure = chosen?.current_version?.structure;

    const setParam = (key: string, id: string | null) => setSp((prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set(key, id);
        else next.delete(key);
        return next;
    }, { replace: true });
    const pick = (id: string | null) => setParam("template", id);
    // Deal values fill the form; anything typed later wins until another deal is picked.
    const dealDefaults = fromDeal ? {
        name: fromDeal.name,
        company_id: fromDeal.company_id ?? "",
        owner_membership_id: fromDeal.project_manager_membership_id ?? "",
        description: fromDeal.description ?? "",
        ...(!fromDeal.financials_hidden && Number(fromDeal.value) > 0 ? { budget_amount: String(Number(fromDeal.value)), currency: fromDeal.currency } : {}),
    } : {};
    // The signed contract is the agreed scope: its title and value win over the deal's.
    const contractDefaults = fromContract ? {
        name: fromContract.title,
        ...(fromContract.primary_company_id && { company_id: fromContract.primary_company_id }),
        ...(!fromContract.confidential_hidden && Number(fromContract.total_value) > 0 ? { budget_amount: String(Number(fromContract.total_value)), ...(fromContract.currency && { currency: fromContract.currency }) } : {}),
    } : {};

    return (
        <Page width="narrow">
            <PageHeader title="New project" back={{ to: Routes.projects.root, label: "Projects" }} description="Start blank or from a template; a template copies milestones, deliverables, checklists and starter tasks." />
            <div className="space-y-6">
                <Section title="Start from">
                    {templates.isPending ? (
                        <div className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Template">
                            {[{ id: null as string | null, name: "Blank project", description: "No milestones or tasks yet.", meta: null as string | null }, ...(templates.data ?? []).map((t) => ({
                                id: t.id as string | null,
                                name: t.name,
                                description: t.description ?? "",
                                meta: `${t.current_version?.structure.milestones?.length ?? 0} milestones · ${t.current_version?.structure.tasks?.length ?? 0} tasks · v${t.current_version?.version_number ?? 1}`,
                            }))].map((t) => {
                                const active = (templateId ?? null) === t.id;
                                return (
                                    <button
                                        key={t.id ?? "blank"}
                                        type="button"
                                        role="radio"
                                        aria-checked={active}
                                        onClick={() => pick(t.id)}
                                        className={cn("flex items-start gap-3 rounded-lg border bg-card p-3 text-left transition-colors", active ? "border-primary ring-1 ring-primary" : "border-border hover:border-border-strong")}
                                    >
                                        <div className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground">{t.id ? <FileStack className="size-4" /> : <Sparkles className="size-4" />}</div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2 text-[13px] font-medium text-foreground">{t.name}{active && <Check className="size-3.5 text-primary" />}</div>
                                            {t.description && <div className="line-clamp-2 text-xs text-muted-foreground">{t.description}</div>}
                                            {t.meta && <div className="mt-1 text-xs text-ash">{t.meta}</div>}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {structure?.milestones?.length ? (
                        <p className="text-xs text-muted-foreground">Milestones: {structure.milestones.map((m) => `${m.name} (day ${m.offset_days ?? 0})`).join(" · ")}. Dates are counted from the planned start.</p>
                    ) : null}
                </Section>

                {contractId && canContracts && (
                    <Section title="From a contract" description="The contract is linked to the new project as its primary project.">
                        {contract.isPending ? <Skeleton className="h-9 w-64" /> : fromContract ? (
                            <div className="flex max-w-md items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-[13px]">
                                <FileSignature className="size-4 shrink-0 text-muted-foreground" />
                                <span className="min-w-0 flex-1 truncate text-foreground"><span className="font-mono text-muted-foreground">{fromContract.number}</span> · {fromContract.title}</span>
                                <Button type="button" variant="ghost" size="icon-sm" aria-label="Don't link the contract" onClick={() => setParam("contract", null)}><X /></Button>
                            </div>
                        ) : <p className="text-xs text-danger">This contract was not found.</p>}
                        {!!fromContract?.projects.length && <p className="text-xs text-muted-foreground">Already linked to {fromContract.projects.map((x) => x.project.name).join(", ")}. The new project is linked too.</p>}
                    </Section>
                )}

                {canDeals && (
                    <Section title="From a deal" description="Optional: prefills the project from a CRM deal and links them.">
                        <div className="max-w-md">
                            <DealPicker value={dealId} currentName={fromDeal?.name} onChange={(id) => setParam("deal", id)} />
                        </div>
                        {dealId && deal.isPending && <Skeleton className="h-4 w-48" />}
                        {fromDeal?.project && <p className="text-xs text-danger">This deal already has a project ({fromDeal.project.name}).</p>}
                    </Section>
                )}

                <div className="rounded-lg border border-border bg-card p-4 md:p-5">
                    <ProjectForm
                        templateId={templateId}
                        customerName={fromContract?.primary_company?.name ?? fromDeal?.company?.name}
                        owner={fromDeal?.project_manager ?? null}
                        defaults={{ company_id: sp.get("customer") ?? "", type_id: chosen?.type?.id ?? "__none", ...dealDefaults, ...contractDefaults }}
                        submitLabel="Create project"
                        pending={create.isPending}
                        onCancel={() => navigate(Routes.projects.root)}
                        onSubmit={(dto) => create.mutate({ ...dto, deal_id: fromDeal?.id, contract_id: fromContract?.id }, { onSuccess: (p) => navigate(Routes.projects.project(p.id)) })}
                    />
                </div>
            </div>
        </Page>
    );
}
