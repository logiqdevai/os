import { useEffect, useMemo, useState } from "react";
import { addDays, addMonths, endOfMonth, format, startOfMonth } from "date-fns";
import { Activity, Building2, CalendarClock, CalendarArrowUp, CircleDot, Contact, Flag, Shapes, Tag, UserRound, Users } from "lucide-react";
import type { FilterDef, FilterOption } from "@/components/ui/filter-menu";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { usePermission } from "@/hooks/use-permission";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { personName } from "@/lib/format";
import { useProjectPeople, useProjectStatuses, useProjectTypes } from "@/features/projects/hooks/use-projects";
import { useCompany, useCompanyLookup } from "@/features/crm/companies/hooks/use-companies";
import { useContact, useContactLookup } from "@/features/crm/contacts/hooks/use-contacts";
import { useTags } from "@/features/crm/tags/hooks/use-tags";
import { ProjectDueFilterOptions, ProjectHealthFormOptions, ProjectPriorityFormOptions, ProjectStartFilterOptions } from "@/config/constants/dropdowns/projects/project-form.options";

/** URL keys of the Filter menu (everything except stage, favorites and view, which have their own controls). */
export const PROJECT_FILTER_KEYS = ["status_id", "health", "priority", "type_id", "company_id", "contact_id", "owner_id", "member_id", "tag_id", "due", "start"] as const;

const dot = (color: string | null | undefined) => <span className="size-2 shrink-0 rounded-full bg-muted-foreground" style={color ? { backgroundColor: color } : undefined} aria-hidden />;
const iso = (d: Date) => format(d, "yyyy-MM-dd");

/** `start` preset of the URL → `start_from` / `start_to` of GET /projects. */
export function startRange(preset: string | undefined, today = new Date()): { start_from?: string; start_to?: string } {
    switch (preset) {
        case "last_30_days": return { start_from: iso(addDays(today, -30)), start_to: iso(today) };
        case "this_month": return { start_from: iso(startOfMonth(today)), start_to: iso(endOfMonth(today)) };
        case "next_month": { const m = addMonths(today, 1); return { start_from: iso(startOfMonth(m)), start_to: iso(endOfMonth(m)) }; }
        case "next_90_days": return { start_from: iso(today), start_to: iso(addDays(today, 90)) };
        default: return {};
    }
}

/**
 * Filter definitions of the project list: status, health, priority, type, customer, contact (stakeholder), owner,
 * member, tags, target date and start date. Customer, contact and people lists search the server as you type; the
 * chosen value keeps its label even when it is not in the latest search results. Customer and contact filters need
 * `crm.companies.read` / `crm.contacts.read`.
 */
export function useProjectFilters(values: Record<string, string | undefined>): FilterDef[] {
    const canCompanies = usePermission("crm.companies.read");
    const canContacts = usePermission("crm.contacts.read");
    const [companySearch, setCompanySearch] = useState("");
    const [contactSearch, setContactSearch] = useState("");
    const [peopleSearch, setPeopleSearch] = useState("");
    const [labels, setLabels] = useState<Record<string, string>>({});
    const statuses = useProjectStatuses();
    const types = useProjectTypes();
    const tags = useTags("PROJECT");
    const companies = useCompanyLookup(useDebouncedValue(companySearch), canCompanies);
    const contacts = useContactLookup(useDebouncedValue(contactSearch), undefined, canContacts);
    const people = useProjectPeople(useDebouncedValue(peopleSearch));
    const company = useCompany(canCompanies && values.company_id && !labels[values.company_id] ? values.company_id : undefined);
    const contact = useContact(canContacts && values.contact_id && !labels[values.contact_id] ? values.contact_id : undefined);

    const companyOptions = useMemo<FilterOption[]>(() => (companies.data ?? []).map((c) => ({ id: c.id, label: c.name })), [companies.data]);
    const contactOptions = useMemo<FilterOption[]>(() => (contacts.data ?? []).map((c) => ({ id: c.id, label: [c.first_name, c.last_name].filter(Boolean).join(" ") + (c.company ? ` · ${c.company.name}` : "") })), [contacts.data]);
    const peopleOptions = useMemo<FilterOption[]>(() => (people.data ?? []).map((p) => ({ id: p.id, label: personName(p.user), icon: <MemberAvatar person={p.user} size="xs" /> })), [people.data]);
    // Labels seen in any search, so a chosen value keeps its name after the search moves on.
    useEffect(() => {
        const seen = Object.fromEntries([...companyOptions, ...contactOptions, ...peopleOptions].map((o) => [o.id, o.label]));
        setLabels((l) => (Object.keys(seen).every((k) => l[k] === seen[k]) ? l : { ...l, ...seen }));
    }, [companyOptions, contactOptions, peopleOptions]);

    /** Keep the chosen value in the list (and its label in the chip) when the search moved on. */
    const withSelected = (options: FilterOption[], id: string | undefined, fallback?: string | null): FilterOption[] => {
        if (!id || id === "all" || options.some((o) => o.id === id)) return options;
        const label = labels[id] ?? fallback;
        return label ? [{ id, label }, ...options] : options;
    };
    const person = (key: "owner_id" | "member_id") => withSelected([{ id: "me", label: "Me" }, ...peopleOptions], values[key]);

    const defs: (FilterDef | false)[] = [
        { key: "status_id", label: "Status", icon: CircleDot, options: [{ id: "all", label: "Any status" }, ...(statuses.data ?? []).map((s) => ({ id: s.id, label: s.name, icon: dot(s.color) }))] },
        { key: "health", label: "Health", icon: Activity, multiple: true, options: ProjectHealthFormOptions },
        { key: "priority", label: "Priority", icon: Flag, multiple: true, options: ProjectPriorityFormOptions },
        { key: "type_id", label: "Type", icon: Shapes, options: [{ id: "all", label: "Any type" }, ...(types.data ?? []).map((t) => ({ id: t.id, label: t.name }))] },
        canCompanies && {
            key: "company_id", label: "Customer", icon: Building2, onSearch: setCompanySearch, searchPlaceholder: "Search customers…",
            options: [{ id: "all", label: "Any customer" }, ...withSelected(companyOptions, values.company_id, company.data?.name)],
        },
        canContacts && {
            key: "contact_id", label: "Contact", icon: Contact, onSearch: setContactSearch, searchPlaceholder: "Search contacts…",
            options: [{ id: "all", label: "Any contact" }, ...withSelected(contactOptions, values.contact_id, contact.data ? [contact.data.first_name, contact.data.last_name].filter(Boolean).join(" ") : null)],
        },
        { key: "owner_id", label: "Owner", icon: UserRound, onSearch: setPeopleSearch, searchPlaceholder: "Search people…", options: [{ id: "all", label: "Anyone" }, ...person("owner_id")] },
        { key: "member_id", label: "Member", icon: Users, onSearch: setPeopleSearch, searchPlaceholder: "Search people…", options: [{ id: "all", label: "Anyone" }, ...person("member_id")] },
        { key: "tag_id", label: "Tags", icon: Tag, multiple: true, options: (tags.data ?? []).map((t) => ({ id: t.id, label: t.name, icon: dot(t.color) })) },
        { key: "due", label: "Target date", icon: CalendarClock, options: ProjectDueFilterOptions },
        { key: "start", label: "Start date", icon: CalendarArrowUp, options: ProjectStartFilterOptions },
    ];
    return defs.filter((d): d is FilterDef => !!d);
}
