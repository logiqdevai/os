import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Building2, FileSignature, FileText, FolderKanban, LifeBuoy, ListTodo, Plus, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { MemberAvatar, MemberAvatarStack } from "@/components/ui/member-avatar";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, NoAccessState } from "@/components/ui/states";
import { Can } from "@/components/access/can";
import { toast } from "@/hooks/use-toast";
import { usePermission, usePermissions } from "@/hooks/use-permission";
import { formatDate, formatMoney, formatRelative } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { cn } from "@/lib/utils";
import { useTasks } from "@/features/tasks/hooks/use-tasks";
import type { Task, TaskRecordLink } from "@/features/tasks/interfaces/tasks.interfaces";
import { useProjects } from "@/features/projects/hooks/use-projects";
import type { ProjectListItem } from "@/features/projects/interfaces/projects.interfaces";
import { useProposals } from "@/features/proposals/hooks/use-proposals";
import type { ProposalListItem } from "@/features/proposals/interfaces/proposals.interfaces";
import { useContracts } from "@/features/contracts/hooks/use-contracts";
import type { ContractListItem } from "@/features/contracts/interfaces/contracts.interfaces";
import { useCompanyBillingProfile, useInvoices } from "@/features/billing/hooks/use-billing";
import type { Invoice } from "@/features/billing/interfaces/billing.interfaces";
import { useTickets } from "@/features/support/hooks/use-support";
import type { TicketListItem } from "@/features/support/interfaces/support.interfaces";
import { TaskPriorityFormOptions } from "@/config/constants/dropdowns/tasks/task-form.options";
import { TaskCreateForm } from "@/components/tasks/task-create-form";
import { HealthBadge, ProgressBar, ProjectDot, ProjectStatusBadge, toneVariant } from "@/components/projects/project-badges";
import { ProposalStatusBadge } from "@/components/proposals/proposal-badges";
import { ContractStatusBadge, contractValue } from "@/components/contracts/contract-badges";
import { InvoiceStatusBadge } from "@/components/billing/billing-badges";
import { BillingProfileDialog } from "@/components/billing/billing-profile-dialog";
import { PriorityBadge, SlaChip, TicketStatusBadge } from "@/components/support/support-badges";
import { TicketCreateDialog } from "@/components/support/ticket-create-dialog";
import type { TicketCreateDefaults } from "@/components/support/ticket-create-form";
import { Routes } from "@/routes/routes";
import { todayIso } from "@/lib/datetime-input";

/**
 * Customer 360 — the records other modules keep for a CRM customer, shown as tabs on the company and contact pages.
 * Every tab reads through its owning module's list API with that module's read key; nothing is copied into CRM.
 *  - Company-owned records (projects, proposals, contracts, billing profile, invoices) are listed for the company. On a
 *    contact page that is the contact's company (`viaCompany` shows a caption saying so).
 *  - Person records (tasks via TaskLink, tickets via requester) are listed for the record itself.
 */

type CompanyRef = { id: string; name: string };
const PAGE_SIZE = 25;

/** "Showing … of Acme" caption for company records on a contact page. */
function ViaCompany({ company }: { company: CompanyRef }) {
    return (
        <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Building2 className="size-3.5" /> Records of <Link to={Routes.crm.company(company.id)} className="font-medium text-foreground hover:underline">{company.name}</Link>
        </p>
    );
}

/** A contact without a company has no company-owned records (projects, contracts, invoices need a customer company). */
export function NoCompanyState({ what, action }: { what: string; action?: ReactNode }) {
    return <EmptyState icon={Building2} title="No company linked" description={`${what} belong to a customer company. Link this contact to a company to see them here.`} action={action} />;
}

function Toolbar({ children }: { children: ReactNode }) {
    return <div className="mb-2 flex flex-wrap items-center justify-end gap-2">{children}</div>;
}

// --- Tasks ---------------------------------------------------------------------------------------

/**
 * Tasks linked to the record (06 §13 TaskLink; 02 §14 sales follow-ups).
 * @perm VIEW tasks.tasks.read · create tasks.tasks.create (+ the record's CRM read key)
 * @api GET /tasks?linked_entity_type=&linked_entity_id= · POST /tasks { links }
 */
export function CustomerTasksTab({ link, recordName }: { link: TaskRecordLink; recordName: string }) {
    const canRead = usePermission("tasks.tasks.read");
    const [page, setPage] = useState(1);
    const [state, setState] = useState<"open" | "all">("open");
    const [creating, setCreating] = useState(false);
    const params: Record<string, unknown> = { linked_entity_type: link.entity_type, linked_entity_id: link.entity_id, page, limit: PAGE_SIZE, order_by: "due_date", order_direction: "asc", ...(state === "open" && { open: true }) };
    const tasks = useTasks(params, canRead);
    if (!canRead) return <NoAccessState description="Viewing tasks needs the tasks.tasks.read permission." />;
    const today = todayIso();
    const columns: DataTableColumn<Task>[] = [
        { key: "id", header: "ID", className: "w-20 whitespace-nowrap font-mono text-xs text-muted-foreground", cell: (t) => t.identifier },
        { key: "title", header: "Title", cell: (t) => <div className="min-w-0"><div className="line-clamp-1 font-medium text-foreground">{t.title}</div>{t.project && <div className="truncate text-xs text-muted-foreground">{t.project.name}</div>}</div> },
        { key: "status", header: "Status", hideBelow: "sm", cell: (t) => t.status ? <Badge variant={toneVariant(t.status.color)}>{t.status.name}</Badge> : null },
        { key: "priority", header: "Priority", hideBelow: "md", cell: (t) => <span className="text-xs text-muted-foreground">{getDropdownOptionLabel(TaskPriorityFormOptions, t.priority)}</span> },
        { key: "due", header: "Due", hideBelow: "md", cell: (t) => <span className={cn("text-xs", t.due_date && t.due_date.slice(0, 10) < today && t.status?.category !== "DONE" && t.status?.category !== "CANCELLED" && "text-danger")}>{formatDate(t.due_date, "d MMM")}</span> },
        { key: "assignee", header: <span className="sr-only">Assignees</span>, className: "w-10", cell: (t) => <MemberAvatarStack people={t.assignees} size="xs" /> },
    ];
    return (
        <div>
            <Toolbar>
                <Select value={state} onValueChange={(v) => { setState(v as "open" | "all"); setPage(1); }}>
                    <SelectTrigger className="h-8 w-28" aria-label="Filter tasks"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="all">All</SelectItem>
                    </SelectContent>
                </Select>
                <Can permission="tasks.tasks.create"><Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus /> Task</Button></Can>
            </Toolbar>
            <DataTable
                columns={columns}
                data={tasks.data?.data}
                rowKey={(t) => t.id}
                loading={tasks.isFetching}
                error={tasks.error}
                onRetry={() => tasks.refetch()}
                pagination={tasks.data?.pagination}
                onPageChange={setPage}
                rowHref={(t) => Routes.tasks.task(t.identifier)}
                empty={{ icon: ListTodo, title: state === "open" ? "No open tasks" : "No tasks yet", description: `Follow-ups and work for ${recordName} appear here.` }}
            />
            <Dialog open={creating} onOpenChange={setCreating}>
                <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[680px] sm:rounded-2xl">
                    <DialogHeader className="sr-only">
                        <DialogTitle>New task</DialogTitle>
                        <DialogDescription>Create a task linked to {recordName}. Press Ctrl+Enter to save.</DialogDescription>
                    </DialogHeader>
                    {creating && (
                        <TaskCreateForm
                            variant="modal"
                            defaults={{ links: [link] }}
                            onCancel={() => setCreating(false)}
                            onCreated={(task) => toast({ title: "Task created", description: `${task.identifier} · ${task.title}` })}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}

// --- Projects ------------------------------------------------------------------------------------

/**
 * Projects delivered for the customer company (05; Project.company_id).
 * @perm VIEW projects.projects.read · create projects.projects.create · @api GET /projects?company_id=
 */
export function CustomerProjectsTab({ company, viaCompany }: { company: CompanyRef | null; viaCompany?: boolean }) {
    const canRead = usePermission("projects.projects.read");
    const [page, setPage] = useState(1);
    const projects = useProjects({ company_id: company?.id, include_closed: true, page, limit: PAGE_SIZE }, canRead && !!company);
    if (!canRead) return <NoAccessState description="Viewing projects needs the projects.projects.read permission." />;
    if (!company) return <NoCompanyState what="Projects" />;
    const columns: DataTableColumn<ProjectListItem>[] = [
        { key: "name", header: "Project", cell: (p) => <div className="flex min-w-0 items-center gap-2"><ProjectDot color={p.color} /><div className="min-w-0"><div className="truncate font-medium text-foreground">{p.name}</div>{p.code && <div className="truncate text-xs text-muted-foreground">{p.code}</div>}</div></div> },
        { key: "status", header: "Status", cell: (p) => <ProjectStatusBadge status={p.status} />, hideBelow: "sm" },
        { key: "health", header: "Health", cell: (p) => <HealthBadge health={p.health} />, hideBelow: "md" },
        { key: "progress", header: "Progress", hideBelow: "lg", cell: (p) => <div className="flex w-28 items-center gap-2"><ProgressBar value={p.progress_percent ?? 0} /><span className="text-xs tabular text-muted-foreground">{Math.round(p.progress_percent ?? 0)}%</span></div> },
        { key: "due", header: "Target", cell: (p) => formatDate(p.target_completion), hideBelow: "md" },
        { key: "owner", header: <span className="sr-only">Owner</span>, cell: (p) => <MemberAvatar person={p.owner?.user} emptyLabel="No owner" />, className: "w-12" },
    ];
    return (
        <div>
            {viaCompany && <ViaCompany company={company} />}
            <Toolbar><Can permission="projects.projects.create"><Button size="sm" variant="outline" asChild><Link to={`${Routes.projects.newProject}?customer=${company.id}`}><Plus /> Project</Link></Button></Can></Toolbar>
            <DataTable
                columns={columns}
                data={projects.data?.data}
                rowKey={(p) => p.id}
                loading={projects.isFetching}
                error={projects.error}
                onRetry={() => projects.refetch()}
                pagination={projects.data?.pagination}
                onPageChange={setPage}
                rowHref={(p) => Routes.projects.project(p.id)}
                empty={{ icon: FolderKanban, title: "No projects yet", description: `Projects for ${company.name} appear here.` }}
            />
        </div>
    );
}

// --- Proposals -----------------------------------------------------------------------------------

/**
 * Proposals for the customer company, or addressed to the contact when it has no company (03).
 * @perm VIEW proposals.proposals.read · create proposals.proposals.create · @api GET /proposals?company_id= | ?contact_id=
 */
export function CustomerProposalsTab({ company, contactId, viaCompany }: { company: CompanyRef | null; contactId?: string; viaCompany?: boolean }) {
    const canRead = usePermission("proposals.proposals.read");
    const [page, setPage] = useState(1);
    const filter = company ? { company_id: company.id } : contactId ? { contact_id: contactId } : null;
    const proposals = useProposals({ ...filter, page, limit: PAGE_SIZE }, canRead && !!filter);
    if (!canRead) return <NoAccessState description="Viewing proposals needs the proposals.proposals.read permission." />;
    if (!filter) return <NoCompanyState what="Proposals" />;
    const newHref = `${Routes.proposals.newProposal}?${new URLSearchParams({ ...(company && { company: company.id }), ...(contactId && { contact: contactId }) })}`;
    const columns: DataTableColumn<ProposalListItem>[] = [
        { key: "proposal", header: "Proposal", cell: (r) => <div className="min-w-0"><div className="font-mono text-xs text-muted-foreground">{r.number}</div><div className="truncate font-medium text-foreground">{r.title}</div></div> },
        { key: "contact", header: "Addressed to", hideBelow: "lg", cell: (r) => r.contact ? <span className={cn("truncate", r.contact.id === contactId && "font-medium text-foreground")}>{[r.contact.first_name, r.contact.last_name].filter(Boolean).join(" ")}</span> : <span className="text-muted-foreground">—</span> },
        { key: "status", header: "Status", cell: (r) => <ProposalStatusBadge status={r.status} /> },
        { key: "valid", header: "Valid until", hideBelow: "md", cell: (r) => <span className="text-muted-foreground">{r.valid_until ? formatDate(r.valid_until) : "—"}</span> },
        { key: "total", header: "Total", className: "text-right tabular", headerClassName: "text-right", cell: (r) => formatMoney(r.gross_total, r.currency) },
    ];
    return (
        <div>
            {viaCompany && company && <ViaCompany company={company} />}
            <Toolbar><Can permission="proposals.proposals.create"><Button size="sm" variant="outline" asChild><Link to={newHref}><Plus /> Proposal</Link></Button></Can></Toolbar>
            <DataTable
                columns={columns}
                data={proposals.data?.data}
                rowKey={(r) => r.id}
                loading={proposals.isFetching}
                error={proposals.error}
                onRetry={() => proposals.refetch()}
                pagination={proposals.data?.pagination}
                onPageChange={setPage}
                rowHref={(r) => Routes.proposals.proposal(r.id)}
                empty={{ icon: FileText, title: "No proposals yet" }}
            />
        </div>
    );
}

// --- Contracts -----------------------------------------------------------------------------------

/**
 * Contracts whose primary party is the customer company (04; Contract.primary_company_id).
 * @perm VIEW contracts.contracts.read · create contracts.contracts.create · @api GET /contracts?primary_company_id=
 */
export function CustomerContractsTab({ company, viaCompany }: { company: CompanyRef | null; viaCompany?: boolean }) {
    const canRead = usePermission("contracts.contracts.read");
    const [page, setPage] = useState(1);
    const contracts = useContracts({ primary_company_id: company?.id, page, limit: PAGE_SIZE }, canRead && !!company);
    if (!canRead) return <NoAccessState description="Viewing contracts needs the contracts.contracts.read permission." />;
    if (!company) return <NoCompanyState what="Contracts" />;
    const columns: DataTableColumn<ContractListItem>[] = [
        { key: "contract", header: "Contract", cell: (c) => <div className="min-w-0"><div className="font-mono text-xs text-muted-foreground">{c.number}</div><div className="truncate font-medium text-foreground">{c.title}</div></div> },
        { key: "type", header: "Type", hideBelow: "lg", cell: (c) => c.type?.name ?? <span className="text-muted-foreground">—</span> },
        { key: "status", header: "Status", cell: (c) => <ContractStatusBadge status={c.status} /> },
        { key: "end", header: "Ends", hideBelow: "md", cell: (c) => <span className="text-muted-foreground">{c.end_date ? formatDate(c.end_date) : "—"}</span> },
        { key: "value", header: "Value", hideBelow: "sm", className: "text-right tabular", headerClassName: "text-right", cell: (c) => contractValue(c.total_value, c.currency, c.confidential_hidden) },
    ];
    return (
        <div>
            {viaCompany && <ViaCompany company={company} />}
            <Toolbar><Can permission="contracts.contracts.create"><Button size="sm" variant="outline" asChild><Link to={`${Routes.contracts.newContract}?company=${company.id}`}><Plus /> Contract</Link></Button></Can></Toolbar>
            <DataTable
                columns={columns}
                data={contracts.data?.data}
                rowKey={(c) => c.id}
                loading={contracts.isFetching}
                error={contracts.error}
                onRetry={() => contracts.refetch()}
                pagination={contracts.data?.pagination}
                onPageChange={setPage}
                rowHref={(c) => Routes.contracts.contract(c.id)}
                empty={{ icon: FileSignature, title: "No contracts yet" }}
            />
        </div>
    );
}

// --- Billing -------------------------------------------------------------------------------------

/**
 * Billing of the customer company (08): billing profile balance and its invoices.
 * @perm VIEW finance.invoices.read · create profile finance.billing_profiles.manage · new invoice finance.invoices.create
 * @api GET /billing/profiles/by-company/:companyId · GET /billing/invoices?company_id=
 */
export function CustomerBillingTab({ company, viaCompany }: { company: CompanyRef | null; viaCompany?: boolean }) {
    const p = usePermissions();
    const canRead = p.can("finance.invoices.read");
    const [page, setPage] = useState(1);
    const [creating, setCreating] = useState(false);
    const profile = useCompanyBillingProfile(company?.id, canRead && !!company);
    const invoices = useInvoices({ company_id: company?.id, page, limit: PAGE_SIZE }, canRead && !!company);
    if (!canRead) return <NoAccessState description="Viewing billing needs the finance.invoices.read permission." />;
    if (!company) return <NoCompanyState what="Billing profiles and invoices" />;
    const bp = profile.data;
    const columns: DataTableColumn<Invoice>[] = [
        { key: "number", header: "Invoice", cell: (i) => <span className="font-medium text-foreground">{i.status === "DRAFT" ? "Draft" : i.number}</span> },
        { key: "status", header: "Status", cell: (i) => <InvoiceStatusBadge status={i.status} /> },
        { key: "issued", header: "Issued", cell: (i) => formatDate(i.issue_date), hideBelow: "lg" },
        { key: "due", header: "Due", cell: (i) => <span className={cn(i.status === "OVERDUE" && "text-danger")}>{formatDate(i.due_date)}</span>, hideBelow: "md" },
        { key: "total", header: "Total", cell: (i) => <span className="tabular">{formatMoney(i.total, i.currency)}</span>, className: "text-right", headerClassName: "text-right", hideBelow: "sm" },
        { key: "due_amount", header: "Amount due", cell: (i) => <span className="tabular font-medium text-foreground">{formatMoney(i.amount_due, i.currency)}</span>, className: "text-right", headerClassName: "text-right" },
    ];
    return (
        <div className="space-y-4">
            {viaCompany && <ViaCompany company={company} />}
            {profile.isPending ? <Skeleton className="h-24 w-full rounded-2xl" /> : bp ? (
                <>
                    <StatGrid>
                        <StatCard label="Outstanding" value={formatMoney(bp.balance.outstanding, bp.currency)} hint={`${bp.balance.open_invoices} open invoice${bp.balance.open_invoices === 1 ? "" : "s"}`} tone={Number(bp.balance.outstanding) > 0 ? "warning" : "default"} />
                        <StatCard label="Invoiced" value={formatMoney(bp.balance.invoiced, bp.currency)} />
                        {bp.balance.paid !== null && <StatCard label="Paid" value={formatMoney(bp.balance.paid, bp.currency)} tone="success" />}
                        <StatCard label="Payment terms" value={`${bp.payment_terms_days} days`} hint={bp.billing_email ?? undefined} />
                    </StatGrid>
                    <Toolbar>
                        <Button size="sm" variant="ghost" asChild><Link to={Routes.billing.customer(bp.id)}>Billing profile</Link></Button>
                        <Can permission="finance.invoices.create"><Button size="sm" variant="outline" asChild><Link to={`${Routes.billing.newInvoice}?customer=${bp.id}`}><Plus /> Invoice</Link></Button></Can>
                    </Toolbar>
                </>
            ) : (
                <EmptyState
                    compact
                    icon={Receipt}
                    title="No billing profile yet"
                    description={`A billing profile is needed to invoice ${company.name}.`}
                    action={p.can("finance.billing_profiles.manage") && <Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus /> Create billing profile</Button>}
                />
            )}
            {(bp || invoices.data?.data.length) ? (
                <DataTable
                    columns={columns}
                    data={invoices.data?.data}
                    rowKey={(i) => i.id}
                    loading={invoices.isFetching}
                    error={invoices.error}
                    onRetry={() => invoices.refetch()}
                    pagination={invoices.data?.pagination}
                    onPageChange={setPage}
                    rowHref={(i) => Routes.billing.invoice(i.id)}
                    empty={{ icon: Receipt, title: "No invoices yet" }}
                />
            ) : null}
            <BillingProfileDialog open={creating} onOpenChange={setCreating} company={company} />
        </div>
    );
}

// --- Tickets -------------------------------------------------------------------------------------

/**
 * Support tickets of the company, or raised by the contact (13).
 * @perm VIEW support.tickets.read · @api GET /support/tickets?company_id= | ?requester_contact_id=
 */
export function CustomerTicketsTab({ companyId, contactId, createDefaults }: { companyId?: string; contactId?: string; createDefaults?: TicketCreateDefaults }) {
    const canRead = usePermission("support.tickets.read");
    const [creating, setCreating] = useState(false);
    const [page, setPage] = useState(1);
    const [state, setState] = useState<"open" | "all">("open");
    const filter = contactId ? { requester_contact_id: contactId } : { company_id: companyId };
    const tickets = useTickets({ ...filter, state, page, limit: PAGE_SIZE }, canRead);
    if (!canRead) return <NoAccessState description="Viewing tickets needs the support.tickets.read permission." />;
    const columns: DataTableColumn<TicketListItem>[] = [
        { key: "subject", header: "Ticket", cell: (t) => <div className="min-w-0"><div className="text-xs tabular text-muted-foreground">{t.reference}</div><div className="truncate font-medium text-foreground">{t.subject}</div></div> },
        { key: "status", header: "Status", cell: (t) => <TicketStatusBadge status={t.status} />, hideBelow: "sm" },
        { key: "priority", header: "Priority", cell: (t) => <PriorityBadge priority={t.priority} />, hideBelow: "md" },
        { key: "sla", header: "SLA", cell: (t) => <SlaChip breached={t.sla_breached} atRisk={t.sla_at_risk} due={t.first_response_due_at ?? t.next_response_due_at ?? t.resolution_due_at} />, hideBelow: "lg" },
        { key: "updated", header: "Updated", cell: (t) => <span className="text-xs text-muted-foreground">{formatRelative(t.updated_at)}</span>, hideBelow: "md" },
    ];
    return (
        <div>
            <Toolbar>
                    <Select value={state} onValueChange={(v) => { setState(v as "open" | "all"); setPage(1); }}>
                        <SelectTrigger className="h-8 w-28" aria-label="Filter tickets"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="open">Open</SelectItem>
                            <SelectItem value="all">All</SelectItem>
                        </SelectContent>
                    </Select>
                    {createDefaults && <Can permission="support.tickets.create"><Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus /> Ticket</Button></Can>}
            </Toolbar>
            {createDefaults && <TicketCreateDialog open={creating} onOpenChange={setCreating} defaults={createDefaults} />}
            <DataTable
                columns={columns}
                data={tickets.data?.data}
                rowKey={(t) => t.id}
                loading={tickets.isFetching}
                error={tickets.error}
                onRetry={() => tickets.refetch()}
                pagination={tickets.data?.pagination}
                onPageChange={setPage}
                rowHref={(t) => Routes.support.ticket(t.reference)}
                empty={{ icon: LifeBuoy, title: state === "open" ? "No open tickets" : "No tickets yet" }}
            />
        </div>
    );
}
