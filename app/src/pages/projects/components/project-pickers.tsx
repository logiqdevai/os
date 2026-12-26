import { useState } from "react";
import { EntityPicker } from "@/components/ui/entity-picker";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { useProjectPeople } from "@/features/projects/hooks/use-projects";
import { useCompanyLookup } from "@/features/crm/companies/hooks/use-companies";
import { useDeals } from "@/features/crm/deals/hooks/use-deals";
import { formatMoney } from "@/lib/format";
import { usePermission } from "@/hooks/use-permission";
import { personName } from "@/lib/format";
import type { MemberRef } from "@/features/projects/interfaces/projects.interfaces";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

interface PickerProps {
    value: string | null | undefined;
    onChange: (id: string | null) => void;
    placeholder?: string;
    noneLabel?: string;
    disabled?: boolean;
    /** Show this person even before the list has loaded (e.g. the current owner). */
    selected?: MemberRef | null;
}

/** Owner / member picker (active members of the organization). */
export function PersonPicker({ value, onChange, placeholder = "Choose a person", noneLabel, disabled, selected }: PickerProps) {
    const [search, setSearch] = useState("");
    const people = useProjectPeople(useDebouncedValue(search));
    const rows = [...(people.data ?? [])];
    if (selected && !rows.some((p) => p.id === selected.id)) rows.unshift(selected);
    return (
        <EntityPicker
            items={rows.map((p) => ({ id: p.id, label: personName(p.user), keywords: p.user.email, icon: <MemberAvatar person={p.user} size="xs" />, hint: p.job_title ?? undefined }))}
            value={value}
            onChange={onChange}
            onSearch={setSearch}
            loading={people.isFetching}
            placeholder={placeholder}
            searchPlaceholder="Search people…"
            noneLabel={noneLabel}
            disabled={disabled}
            ariaLabel={placeholder}
        />
    );
}

/** Customer picker (CRM companies). Hidden behind crm.companies.read; shows the current customer otherwise. */
export function CustomerPicker({ value, onChange, currentName, disabled }: { value: string | null | undefined; onChange: (id: string | null) => void; currentName?: string | null; disabled?: boolean }) {
    const canRead = usePermission("crm.companies.read");
    const [search, setSearch] = useState("");
    const companies = useCompanyLookup(useDebouncedValue(search), canRead);
    const rows = (companies.data ?? []).map((c) => ({ id: c.id, label: c.name, keywords: c.website ?? "" }));
    if (value && currentName && !rows.some((r) => r.id === value)) rows.unshift({ id: value, label: currentName, keywords: "" });
    return (
        <EntityPicker
            items={rows}
            value={value}
            onChange={onChange}
            onSearch={setSearch}
            loading={companies.isFetching}
            placeholder={canRead ? "Internal project (no customer)" : currentName ?? "Internal project"}
            searchPlaceholder="Search customers…"
            noneLabel="Internal project (no customer)"
            disabled={disabled || !canRead}
            ariaLabel="Customer"
        />
    );
}

/**
 * CRM deal picker for "New project from a deal": open and won deals the caller can read that have no project yet.
 * Hidden behind crm.deals.read.
 */
export function DealPicker({ value, onChange, currentName, disabled }: { value: string | null | undefined; onChange: (id: string | null) => void; currentName?: string | null; disabled?: boolean }) {
    const canRead = usePermission("crm.deals.read");
    const [search, setSearch] = useState("");
    const deals = useDeals({ search: useDebouncedValue(search) || undefined, status: "OPEN,WON", limit: 20 }, canRead);
    const rows = (deals.data?.data ?? []).filter((d) => !d.project_id || d.id === value).map((d) => ({
        id: d.id, label: d.name, keywords: d.company?.name ?? "", hint: [d.company?.name, d.financials_hidden ? null : formatMoney(d.value, d.currency)].filter(Boolean).join(" · "),
    }));
    if (value && currentName && !rows.some((r) => r.id === value)) rows.unshift({ id: value, label: currentName, keywords: "", hint: "" });
    return (
        <EntityPicker
            items={rows}
            value={value}
            onChange={onChange}
            onSearch={setSearch}
            loading={deals.isFetching}
            placeholder="No deal"
            searchPlaceholder="Search deals…"
            noneLabel="No deal"
            disabled={disabled || !canRead}
            ariaLabel="Deal"
        />
    );
}
