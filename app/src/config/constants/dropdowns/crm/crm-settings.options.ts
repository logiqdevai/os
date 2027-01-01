import type { LossReasonScope, SettingKind } from "@/features/crm/settings/interfaces/settings.interfaces";
import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** CRM settings lists (02 §4, §5, §9, §17). */
export const SettingKindOptions: (DropdownOption<SettingKind> & { description: string })[] = [
    { id: "lead-sources", label: "Lead sources", description: "Where leads and customers come from." },
    { id: "lead-statuses", label: "Lead statuses", description: "Steps a lead goes through before it is converted or lost." },
    { id: "lifecycle-stages", label: "Lifecycle stages", description: "Relationship stage of companies and contacts. Customer stages mark a company as a customer." },
    { id: "loss-reasons", label: "Loss reasons", description: "Why deals and leads are lost, for reporting." },
    { id: "deal-types", label: "Deal types", description: "Kinds of deals, such as new business, upsell or renewal." },
];

export const LossReasonScopeFormOptions: DropdownOption<LossReasonScope>[] = [
    { id: "BOTH", label: "Deals and leads" },
    { id: "DEAL", label: "Deals only" },
    { id: "LEAD", label: "Leads only" },
];

