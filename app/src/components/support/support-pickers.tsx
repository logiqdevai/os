import { useState } from "react";
import { EntityPicker, type PickerItem } from "@/components/ui/entity-picker";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useCompanyLookup } from "@/features/crm/companies/hooks/use-companies";
import { useProjectLookup } from "@/features/projects/hooks/use-projects";

interface Known {
    id: string;
    name: string;
    code?: string | null;
}

interface PickerProps {
    value: string | null | undefined;
    /** `picked` carries the chosen record's display data (for optimistic updates). */
    onChange: (id: string | null, picked: Known | null) => void;
    /** The current selection's display data, so its label shows before (or without) the lookup returning it. */
    known?: Known | null;
    disabled?: boolean;
    /** Load options only while true (e.g. while a dialog is open). */
    enabled?: boolean;
}

/** Display data of the picked item. */
const pick = (items: PickerItem[], id: string | null): Known | null => {
    const item = id ? items.find((i) => i.id === id) : undefined;
    return item ? { id: item.id, name: item.label, code: typeof item.hint === "string" ? item.hint : null } : null;
};

/** Keeps the selected record in the list even when the current search or filter does not return it. */
function withKnown(items: PickerItem[], known: Known | null | undefined): PickerItem[] {
    if (!known || items.some((i) => i.id === known.id)) return items;
    return [{ id: known.id, label: known.name, hint: known.code ?? undefined }, ...items];
}

/** Customer (CRM company) of a ticket — server search, debounced. */
export function TicketCustomerPicker({ value, onChange, known, disabled, enabled = true }: PickerProps) {
    const [search, setSearch] = useState("");
    const companies = useCompanyLookup(useDebouncedValue(search), enabled);
    const items = withKnown((companies.data ?? []).map((c) => ({ id: c.id, label: c.name })), known);
    return (
        <EntityPicker
            items={items}
            value={value}
            onChange={(id) => onChange(id, pick(items, id))}
            onSearch={setSearch}
            loading={companies.isFetching}
            disabled={disabled}
            noneLabel="No customer"
            placeholder="No customer"
            ariaLabel="Customer"
            emptyText={companies.isError ? "Customers are not available to you" : "No customers found"}
        />
    );
}

/** Project of a ticket, limited to the given customer's projects when one is set — server search, debounced. */
export function TicketProjectPicker({ value, onChange, known, disabled, enabled = true, companyId }: PickerProps & { companyId?: string | null }) {
    const [search, setSearch] = useState("");
    const q = useDebouncedValue(search);
    const projects = useProjectLookup({ search: q || undefined, limit: 20, ...(companyId ? { company_id: companyId } : {}) }, enabled);
    const items = withKnown((projects.data ?? []).map((p) => ({ id: p.id, label: p.name, hint: p.code ?? undefined })), known);
    return (
        <EntityPicker
            items={items}
            value={value}
            onChange={(id) => onChange(id, pick(items, id))}
            onSearch={setSearch}
            loading={projects.isFetching}
            disabled={disabled}
            noneLabel="No project"
            placeholder="No project"
            ariaLabel="Project"
            emptyText={projects.isError ? "Projects are not available to you" : companyId ? "This customer has no projects" : "No projects found"}
        />
    );
}
