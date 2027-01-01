import { Building2, ClipboardList, FileSignature, FileText, FolderKanban, Handshake, ListChecks, Receipt, ScrollText, SquareCheckBig, Ticket, UserRound, Vote, type LucideIcon } from "lucide-react";
import { usePermissions } from "@/hooks/use-permission";
import { formatCount, formatDate, formatMoney, formatRelative, personName } from "@/lib/format";
import type { ShareableRecordType } from "@/features/messaging/interfaces/messaging.interfaces";
import * as docs from "@/features/docs/services/docs.services";
import { getProject, getProjects } from "@/features/projects/services/projects.services";
import { getTask, getTasks } from "@/features/tasks/services/tasks.services";
import { getCompanies, getCompany } from "@/features/crm/companies/services/companies.services";
import { getContact, getContacts } from "@/features/crm/contacts/services/contacts.services";
import { getDeal, getDeals } from "@/features/crm/deals/services/deals.services";
import { getTicket, getTickets } from "@/features/support/services/support.services";
import { getInvoice, getInvoices } from "@/features/billing/services/billing.services";
import { getProposal, getProposals } from "@/features/proposals/services/proposals.services";
import { getContract, getContracts } from "@/features/contracts/services/contracts.services";
import { contactName } from "@/features/crm/common/interfaces/crm-common.interfaces";
import { checklistKindLabel } from "@/components/docs/docs-ui";
import { pollMeta } from "@/components/docs/poll-card";
import { Routes } from "@/routes/routes";
import { compactStrings } from "@/lib/utils";

/** One label / value row in the hover popover. */
export interface RecordField { label: string; value: string }
/** A shared record's details, loaded on hover with the reader's own permissions. */
export interface RecordCardData { title: string; /** Readable link once loaded (e.g. /tasks/DEV-1); the id link is used before. */ href?: string; icon?: string | null; badge?: string; summary?: string; fields: RecordField[]; action?: { label: string; href: string } }
/** One search result in the share picker. */
export interface RecordSearchRow { id: string; title: string; subtitle?: string; icon?: string | null }

export type ShareGroup = "Work" | "CRM" | "Support" | "Finance" | "Docs";
export const SHARE_GROUPS: ShareGroup[] = ["Work", "CRM", "Support", "Finance", "Docs"];

export interface ShareType {
    label: string;
    plural: string;
    group: ShareGroup;
    icon: LucideIcon;
    /** Read permission: the share menu shows the type only to people who can read it (the API checks it again with scope). */
    permission: string;
    /** The record's page, from its id alone (the card links there before anything is loaded). */
    href: (id: string) => string;
    details: (id: string) => Promise<RecordCardData>;
    search: (q: string) => Promise<RecordSearchRow[]>;
}

const LIMIT = 20;
const params = (q: string) => ({ search: q || undefined, limit: LIMIT });
const titleCase = (s: string | null | undefined) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ") : undefined);
const who = (m: { user?: Parameters<typeof personName>[0] } | null | undefined) => (m?.user ? personName(m.user) : undefined);
const day = (d: string | null | undefined) => (d ? formatDate(d) : undefined);
/** Rows with a value only. */
const fields = (rows: [string, string | null | undefined | false][]): RecordField[] => rows.filter(([, v]) => !!v).map(([label, value]) => ({ label, value: value as string }));

/**
 * 12 §24 — every record type that can be shared into a message, grouped for the composer's Share menu.
 * Details and search use each module's normal API, so a reader only ever sees what their own role allows.
 */
export const SHARE_TYPES: Record<ShareableRecordType, ShareType> = {
    PROJECT: {
        label: "Project", plural: "Projects", group: "Work", icon: FolderKanban, permission: "projects.projects.read", href: (id) => Routes.projects.project(id),
        details: async (id) => {
            const p = await getProject(id);
            return {
                title: p.name, badge: p.status?.name, summary: p.description ?? undefined,
                fields: fields([["Code", p.code], ["Customer", p.company?.name], ["Progress", `${p.progress_percent ?? 0}%`], ["Health", titleCase(p.health)], ["Target", day(p.target_completion)]]),
            };
        },
        search: async (q) => (await getProjects({ ...params(q), include_closed: true })).data.map((p) => ({ id: p.id, title: p.name, subtitle: compactStrings([p.code, p.company?.name]).join(" · ") })),
    },
    TASK: {
        label: "Task", plural: "Tasks", group: "Work", icon: SquareCheckBig, permission: "tasks.tasks.read", href: (id) => Routes.tasks.task(id),
        details: async (id) => {
            const t = await getTask(id);
            return {
                title: t.title, badge: t.status?.name, href: Routes.tasks.task(t.identifier),
                fields: fields([["Key", t.identifier], ["Project", t.project?.name], ["Priority", titleCase(t.priority)], ["Assignees", t.assignees.map(who).filter(Boolean).join(", ")], ["Due", day(t.due_date)]]),
            };
        },
        search: async (q) => (await getTasks(params(q))).data.map((t) => ({ id: t.id, title: t.title, subtitle: compactStrings([t.identifier, t.status?.name]).join(" · ") })),
    },
    CRM_COMPANY: {
        label: "Customer", plural: "Customers", group: "CRM", icon: Building2, permission: "crm.companies.read", href: (id) => Routes.crm.company(id),
        details: async (id) => {
            const c = await getCompany(id);
            return { title: c.name, badge: titleCase(c.type), fields: fields([["Industry", c.industry], ["Email", c.email], ["Phone", c.phone], ["Website", c.website]]) };
        },
        search: async (q) => (await getCompanies(params(q))).data.map((c) => ({ id: c.id, title: c.name, subtitle: compactStrings([titleCase(c.type), c.industry]).join(" · ") })),
    },
    CRM_CONTACT: {
        label: "Contact", plural: "Contacts", group: "CRM", icon: UserRound, permission: "crm.contacts.read", href: (id) => Routes.crm.contact(id),
        details: async (id) => {
            const c = await getContact(id);
            return { title: contactName(c) || "Contact", fields: fields([["Company", c.company?.name], ["Job title", c.job_title], ["Email", c.email], ["Phone", c.phone || c.mobile]]) };
        },
        search: async (q) => (await getContacts(params(q))).data.map((c) => ({ id: c.id, title: contactName(c) || "Contact", subtitle: compactStrings([c.email, c.company?.name]).join(" · ") })),
    },
    CRM_DEAL: {
        label: "Deal", plural: "Deals", group: "CRM", icon: Handshake, permission: "crm.deals.read", href: (id) => Routes.crm.deal(id),
        details: async (id) => {
            const d = await getDeal(id);
            return {
                title: d.name, badge: d.status === "OPEN" ? d.stage?.name : titleCase(d.status),
                fields: fields([["Customer", d.company?.name], ["Value", d.value !== null && d.value !== undefined ? formatMoney(d.value, d.currency ?? undefined) : null], ["Owner", who(d.owner)], ["Expected close", day(d.expected_close_date)]]),
            };
        },
        search: async (q) => (await getDeals(params(q))).data.map((d) => ({ id: d.id, title: d.name, subtitle: compactStrings([d.stage?.name, d.company?.name]).join(" · ") })),
    },
    TICKET: {
        label: "Ticket", plural: "Tickets", group: "Support", icon: Ticket, permission: "support.tickets.read", href: (id) => Routes.support.ticket(id),
        details: async (id) => {
            const t = await getTicket(id);
            return {
                title: t.subject, badge: t.status?.name, href: Routes.support.ticket(t.reference),
                fields: fields([["Reference", t.reference], ["Priority", titleCase(t.priority)], ["Customer", t.company?.name], ["Assignee", who(t.assignee)], ["Updated", formatRelative(t.updated_at)]]),
            };
        },
        search: async (q) => (await getTickets(params(q))).data.map((t) => ({ id: t.id, title: t.subject, subtitle: compactStrings([t.reference, t.status?.name]).join(" · ") })),
    },
    INVOICE: {
        label: "Invoice", plural: "Invoices", group: "Finance", icon: Receipt, permission: "finance.invoices.read", href: (id) => Routes.billing.invoice(id),
        details: async (id) => {
            const i = await getInvoice(id);
            return {
                title: i.number || "Draft invoice", badge: titleCase(i.status),
                fields: fields([["Customer", i.company?.name], ["Total", formatMoney(i.total, i.currency)], ["Amount due", formatMoney(i.amount_due, i.currency)], ["Issued", day(i.issue_date)], ["Due", day(i.due_date)]]),
            };
        },
        search: async (q) => (await getInvoices(params(q))).data.map((i) => ({ id: i.id, title: i.number || "Draft invoice", subtitle: compactStrings([i.company?.name, formatMoney(i.total, i.currency), titleCase(i.status)]).join(" · ") })),
    },
    PROPOSAL: {
        label: "Proposal", plural: "Proposals", group: "Finance", icon: FileSignature, permission: "proposals.proposals.read", href: (id) => Routes.proposals.proposal(id),
        details: async (id) => {
            const p = await getProposal(id);
            return {
                title: p.title, badge: titleCase(p.status),
                fields: fields([["Number", p.number], ["Customer", p.company?.name], ["Total", p.gross_total !== null && p.gross_total !== undefined ? formatMoney(p.gross_total, p.currency) : null], ["Valid until", day(p.valid_until)]]),
            };
        },
        search: async (q) => (await getProposals(params(q))).data.map((p) => ({ id: p.id, title: p.title, subtitle: compactStrings([p.number, titleCase(p.status)]).join(" · ") })),
    },
    CONTRACT: {
        label: "Contract", plural: "Contracts", group: "Finance", icon: ScrollText, permission: "contracts.contracts.read", href: (id) => Routes.contracts.contract(id),
        details: async (id) => {
            const c = await getContract(id);
            return { title: c.title, badge: titleCase(c.status), fields: fields([["Number", c.number], ["Starts", day(c.start_date)], ["Ends", day(c.end_date)], ["Renews", day(c.renewal_date)]]) };
        },
        search: async (q) => (await getContracts(params(q))).data.map((c) => ({ id: c.id, title: c.title, subtitle: compactStrings([c.number, titleCase(c.status)]).join(" · ") })),
    },
    WIKI_PAGE: {
        label: "Doc", plural: "Docs", group: "Docs", icon: FileText, permission: "docs.pages.read", href: (id) => Routes.docs.page(id),
        details: async (id) => {
            const p = await docs.getPage(id);
            return { title: p.title || "Untitled", icon: p.icon, summary: p.excerpt ?? undefined, fields: fields([["Space", p.space?.name], ["Updated", formatRelative(p.updated_at)]]) };
        },
        search: async (q) => (await docs.getPages(params(q))).data.map((p) => ({ id: p.id, title: p.title || "Untitled", subtitle: p.excerpt ?? undefined, icon: p.icon })),
    },
    WIKI_CHECKLIST: {
        label: "Checklist", plural: "Checklists", group: "Docs", icon: ListChecks, permission: "docs.pages.read", href: (id) => Routes.docs.checklist(id),
        details: async (id) => {
            const c = await docs.getChecklist(id);
            return { title: c.name, badge: checklistKindLabel(c), summary: c.description ?? undefined, fields: fields([["Items", formatCount(c.items?.length ?? c._count?.items ?? 0, "item")]]) };
        },
        search: async (q) => (await docs.getChecklists({ ...params(q), archived: false })).data.map((c) => ({ id: c.id, title: c.name, subtitle: checklistKindLabel(c) })),
    },
    CUSTOM_FORM: {
        label: "Form", plural: "Forms", group: "Docs", icon: ClipboardList, permission: "docs.forms.read", href: (id) => Routes.docs.form(id),
        details: async (id) => {
            const f = await docs.getForm(id);
            return {
                title: f.name, badge: f.status === "PUBLISHED" ? "Open" : f.status === "CLOSED" ? "Closed" : "Draft", summary: f.description ?? undefined, fields: fields([["Space", f.space?.name]]),
                ...(f.status === "PUBLISHED" && { action: { label: "Fill in", href: Routes.docs.fillForm(f.id) } }),
            };
        },
        search: async (q) => (await docs.getForms(params(q))).data.map((f) => ({ id: f.id, title: f.name, subtitle: f.space?.name ?? undefined })),
    },
    /** Shown in the message as a live poll card with voting (see MessageRecordShares), not as a link card. */
    WIKI_POLL: {
        label: "Poll", plural: "Polls", group: "Docs", icon: Vote, permission: "docs.polls.read", href: (id) => Routes.docs.poll(id),
        details: async (id) => {
            const p = await docs.getPoll(id);
            return { title: p.question, badge: p.status === "OPEN" ? "Open" : "Closed", summary: p.description ?? undefined, fields: fields([["Options", formatCount(p.options.length, "option")], ["Voters", p.total_voters !== null ? formatCount(p.total_voters, "voter") : null]]) };
        },
        search: async (q) => (await docs.getPolls({ ...params(q), archived: false })).data.map((p) => ({ id: p.id, title: p.question, subtitle: compactStrings([p.status === "OPEN" ? "Open" : "Closed", pollMeta(p)]).join(" · ") })),
    },
};

/** React Query key of a shared record's details: the card reads it from cache, the popover loads it. */
export const recordDetailsKey = (type: ShareableRecordType, id: string) => ["messaging", "record-details", type, id] as const;

export const SHARE_TYPE_KEYS = Object.keys(SHARE_TYPES) as ShareableRecordType[];

/** Shareable types the person can read (the Share menu and picker tabs only offer these). */
export function useShareableTypes() {
    const access = usePermissions();
    return SHARE_TYPE_KEYS.filter((t) => access.can(SHARE_TYPES[t].permission));
}
