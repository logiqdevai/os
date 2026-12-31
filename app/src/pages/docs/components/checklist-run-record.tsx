import { useState } from "react";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { IndustryOptions } from "@/config/constants/dropdowns/shared/industry.options";
import { Link } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { EntityPicker } from "@/components/ui/entity-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { usePermissions } from "@/hooks/use-permission";
import { Building2, FolderKanban, Handshake, ScrollText, UserRound, type LucideIcon } from "lucide-react";
import { CrmPaths } from "@/pages/crm/crm-paths";
import { getProjects } from "@/features/projects/services/projects.services";
import { getCompanies } from "@/features/crm/companies/services/companies.services";
import { getContacts } from "@/features/crm/contacts/services/contacts.services";
import { getDeals } from "@/features/crm/deals/services/deals.services";
import { getContracts } from "@/features/contracts/services/contracts.services";
import { contactName } from "@/features/crm/common/interfaces/crm-common.interfaces";
import type { ChecklistRunRecord, ChecklistRunRecordType, WikiChecklistKind } from "@/features/docs/interfaces/docs.interfaces";

/**
 * 15 §3 — the business record a checklist run is about (customer, contact, deal, project, contract).
 * Search uses each module's list API, so the picker only offers records the user can read; the API checks the
 * type's read permission again when the run starts.
 */
export const RUN_RECORD_TYPES: ChecklistRunRecordType[] = ["CRM_COMPANY", "CRM_CONTACT", "CRM_DEAL", "PROJECT", "CONTRACT"];

interface RecordSearchRow { id: string; title: string; subtitle?: string }
const LIMIT = 20;
const params = (q: string) => ({ search: q || undefined, limit: LIMIT });
const clean = (xs: (string | null | undefined | false)[]) => xs.filter(Boolean) as string[];

const RECORD_TYPES: Record<ChecklistRunRecordType, { label: string; plural: string; icon: LucideIcon; permission: string; href: (id: string) => string; search: (q: string) => Promise<RecordSearchRow[]> }> = {
    CRM_COMPANY: {
        label: "Customer", plural: "Customers", icon: Building2, permission: "crm.companies.read", href: CrmPaths.company,
        search: async (q) => (await getCompanies(params(q))).data.map((c) => ({ id: c.id, title: c.name, subtitle: c.industry ? getDropdownOptionLabel(IndustryOptions, c.industry) : undefined })),
    },
    CRM_CONTACT: {
        label: "Contact", plural: "Contacts", icon: UserRound, permission: "crm.contacts.read", href: CrmPaths.contact,
        search: async (q) => (await getContacts(params(q))).data.map((c) => ({ id: c.id, title: contactName(c) || "Contact", subtitle: clean([c.email, c.company?.name]).join(" · ") })),
    },
    CRM_DEAL: {
        label: "Deal", plural: "Deals", icon: Handshake, permission: "crm.deals.read", href: CrmPaths.deal,
        search: async (q) => (await getDeals(params(q))).data.map((d) => ({ id: d.id, title: d.name, subtitle: clean([d.stage?.name, d.company?.name]).join(" · ") })),
    },
    PROJECT: {
        label: "Project", plural: "Projects", icon: FolderKanban, permission: "projects.projects.read", href: (id) => `/projects/${id}`,
        search: async (q) => (await getProjects({ ...params(q), include_closed: true })).data.map((p) => ({ id: p.id, title: p.name, subtitle: clean([p.code, p.company?.name]).join(" · ") })),
    },
    CONTRACT: {
        label: "Contract", plural: "Contracts", icon: ScrollText, permission: "contracts.contracts.read", href: (id) => `/contracts/${id}`,
        search: async (q) => (await getContracts(params(q))).data.map((c) => ({ id: c.id, title: c.title, subtitle: c.number ?? undefined })),
    },
};

export const runRecordTypeLabel = (type: ChecklistRunRecordType) => RECORD_TYPES[type].label;

/** The record type a new run of this checklist kind is most likely about. */
export function defaultRunRecordType(kind: WikiChecklistKind): ChecklistRunRecordType | null {
    switch (kind) {
        case "CLIENT_ONBOARDING":
            return "CRM_COMPANY";
        case "PROJECT_KICKOFF":
        case "PROJECT_CLOSEOUT":
        case "RELEASE":
        case "QUALITY_CHECK":
        case "MAINTENANCE":
            return "PROJECT";
        default:
            return null;
    }
}

/** Record types the user can read (and so can link). */
export function useRunRecordTypes() {
    const { can } = usePermissions();
    return RUN_RECORD_TYPES.filter((t) => can(RECORD_TYPES[t].permission));
}

export interface RunRecordValue {
    entity_type: ChecklistRunRecordType;
    entity_id: string | undefined;
}

/** Type select + searchable record picker. `value` null = no record. */
export function ChecklistRunRecordPicker({ value, onChange, types }: { value: RunRecordValue | null; onChange: (v: RunRecordValue | null) => void; types: ChecklistRunRecordType[] }) {
    const [search, setSearch] = useState("");
    const q = useDebouncedValue(search);
    const type = value?.entity_type;
    const results = useQuery({
        queryKey: ["docs", "run-record-search", type, q],
        queryFn: () => RECORD_TYPES[type as ChecklistRunRecordType].search(q),
        enabled: !!type,
        placeholderData: keepPreviousData,
    });
    const items = (results.data ?? []).map((r) => ({ id: r.id, label: r.title, hint: r.subtitle }));
    return (
        <div className="flex flex-col gap-2">
            <Select value={type ?? "none"} onValueChange={(v) => { setSearch(""); onChange(v === "none" ? null : { entity_type: v as ChecklistRunRecordType, entity_id: undefined }); }}>
                <SelectTrigger aria-label="Record type"><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="none">No record</SelectItem>
                    {types.map((t) => <SelectItem key={t} value={t}>{runRecordTypeLabel(t)}</SelectItem>)}
                </SelectContent>
            </Select>
            {type && (
                <EntityPicker
                    items={items}
                    value={value?.entity_id}
                    onChange={(id) => onChange({ entity_type: type, entity_id: id ?? undefined })}
                    onSearch={setSearch}
                    loading={results.isFetching}
                    placeholder={`Choose a ${runRecordTypeLabel(type).toLowerCase()}`}
                    searchPlaceholder={`Search ${RECORD_TYPES[type].plural.toLowerCase()}…`}
                    emptyText={results.isError ? `You cannot read ${RECORD_TYPES[type].plural.toLowerCase()}` : "Nothing found"}
                    ariaLabel={runRecordTypeLabel(type)}
                />
            )}
        </div>
    );
}

/** "Project · Website relaunch" with a link to the record; the name is hidden when the reader cannot read that type. */
export function RunRecordLink({ record, className }: { record: ChecklistRunRecord; className?: string }) {
    const Icon = RECORD_TYPES[record.entity_type].icon;
    const type = runRecordTypeLabel(record.entity_type);
    if (!record.label) return <span className={className}><Icon className="mr-1 inline size-3.5 align-[-2px]" />{type}</span>;
    return (
        <Link to={RECORD_TYPES[record.entity_type].href(record.entity_id)} className={`text-info hover:underline ${className ?? ""}`}>
            <Icon className="mr-1 inline size-3.5 align-[-2px]" />{type}: {record.label}
        </Link>
    );
}

/** Short title of what a run is about: the record's name, else the member's name. */
export function runSubjectTitle(record: ChecklistRunRecord | null, memberName: string | null): string {
    if (record) return record.label ?? runRecordTypeLabel(record.entity_type);
    return memberName ?? "—";
}
