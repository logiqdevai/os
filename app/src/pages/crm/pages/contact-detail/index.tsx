import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, Handshake, Mail, MoreHorizontal, Pencil, Phone, Plus, Trash2, UserPlus } from "lucide-react";
import { Page, PageHeader, KeyValueList } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import { Can } from "@/components/access/can";
import { usePermissions } from "@/hooks/use-permission";
import { MarkdownField } from "@/components/ui/markdown-field";
import { formatDateTime } from "@/lib/format";
import { countryName } from "@/lib/locale-codes.utils";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { ContactRoleFormOptions } from "@/config/constants/dropdowns/crm/contact-role-form.options";
import { useArchiveContact, useContact, useDeleteContact, useRestoreContact, useUpdateContact } from "@/features/crm/contacts/hooks/use-contacts";
import { useDeals } from "@/features/crm/deals/hooks/use-deals";
import type { Deal } from "@/features/crm/deals/interfaces/deals.interfaces";
import { contactName } from "@/features/crm/common/interfaces/crm-common.interfaces";
import { DealStatusBadge, MemberChip, Money, Panel, RecordLink, ToneBadge } from "@/components/crm/crm-ui";
import { ContactFormDialog } from "@/pages/crm/components/contact-form-dialog";
import { DealFormDialog } from "@/pages/crm/components/deal-form-dialog";
import { MemberSelect } from "@/components/crm/crm-pickers";
import { RecordActivities } from "@/pages/crm/components/activity-items";
import { NotesPanel } from "@/pages/crm/components/notes-panel";
import { ContactVaultTab } from "@/pages/crm/components/contact-vault-tab";
import { TagEditor } from "@/components/crm/tag-editor";
import { CustomFieldsPanel } from "@/pages/crm/components/custom-fields";
import { CustomerBillingTab, CustomerContractsTab, CustomerProjectsTab, CustomerProposalsTab, CustomerTasksTab, CustomerTicketsTab } from "@/pages/crm/components/customer-records";
import { RunWorkflowButton } from "@/components/automation/run-workflow-button";
import { InviteDialog } from "@/components/client-portal/invite-dialog";
import { Routes } from "@/routes/routes";

/**
 * Contact page (mockup `contact`) — the whole customer view of one person.
 * @route /crm/contacts/:contactId?tab=activity|deals|tasks|projects|proposals|contracts|billing|tickets|vault|notes
 * @perm VIEW crm.contacts.read · edit crm.contacts.update · archive crm.contacts.archive · delete crm.contacts.delete
 *       tabs: deals crm.deals.read · tasks tasks.tasks.read · projects projects.projects.read · proposals proposals.proposals.read
 *       · contracts contracts.contracts.read · billing finance.invoices.read · tickets support.tickets.read · vault documents.vault.read
 *       · invite to client portal portal.users.manage
 * @api GET /crm/contacts/:id · GET /crm/deals?contact_id= · GET /crm/activities?contact_id= · GET /tasks?linked_entity_type=CRM_CONTACT&linked_entity_id=
 *      · GET /projects|/contracts|/billing/invoices?company_id= (the contact's company) · GET /proposals?company_id=|contact_id= · GET /support/tickets?requester_contact_id=
 * Projects, proposals, contracts and billing belong to the customer company, so they are listed for the contact's company.
 */
export default function ContactDetailPage() {
    const { contactId } = useParams();
    const navigate = useNavigate();
    const [sp, setSp] = useSearchParams();
    const tab = sp.get("tab") ?? "activity";
    const contact = useContact(contactId);
    const p = usePermissions();
    const deals = useDeals({ contact_id: contactId, limit: 100 }, !!contactId && p.can("crm.deals.read"));
    const archive = useArchiveContact();
    const restore = useRestoreContact();
    const del = useDeleteContact();
    const update = useUpdateContact();
    const [editing, setEditing] = useState(false);
    const [newDeal, setNewDeal] = useState(false);
    const [invite, setInvite] = useState(false);
    const [confirm, setConfirm] = useState<"archive" | "delete" | null>(null);

    if (contact.isPending) return <PageSkeleton />;
    if (contact.error) return <Page><ErrorState error={contact.error} onRetry={() => contact.refetch()} /></Page>;
    const c = contact.data;
    const name = contactName(c);
    const company = c.company ? { id: c.company.id, name: c.company.name } : null;
    const canEdit = p.can("crm.contacts.update");

    const dealCols: DataTableColumn<Deal>[] = [
        { key: "name", header: "Deal", cell: (x) => <span className="font-medium text-foreground">{x.name}</span> },
        { key: "stage", header: "Stage", cell: (x) => <ToneBadge tone={x.stage.color}>{x.stage.name}</ToneBadge>, hideBelow: "sm" },
        { key: "status", header: "Status", cell: (x) => <DealStatusBadge status={x.status} />, hideBelow: "md" },
        { key: "value", header: "Value", cell: (x) => <Money value={x.value} currency={x.currency} />, className: "text-right", headerClassName: "text-right" },
    ];

    return (
        <Page width="wide">
            <PageHeader
                back={{ to: Routes.crm.contacts, label: "Contacts" }}
                title={name}
                meta={c.archived_at && <Badge variant="warning">Archived</Badge>}
                description={<>{c.job_title}{c.job_title && c.company && " at "}{c.company && <RecordLink to={Routes.crm.company(c.company.id)} className="text-muted-foreground">{c.company.name}</RecordLink>}</>}
                actions={
                    <>
                        <RunWorkflowButton entityType="CRM_CONTACT" entityId={c.id} size="sm" />
                        {c.email && <Button variant="outline" asChild><a href={`mailto:${c.email}`}><Mail /> <span className="hidden sm:inline">Email</span></a></Button>}
                        {(c.phone || c.mobile) && <Button variant="outline" asChild><a href={`tel:${c.phone ?? c.mobile}`}><Phone /> <span className="hidden sm:inline">Call</span></a></Button>}
                        <Can permission="crm.contacts.update"><Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit</Button></Can>
                        {(p.can("crm.contacts.archive") || p.can("crm.contacts.delete") || p.can("crm.deals.create") || p.can("portal.users.manage")) && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {p.can("crm.deals.create") && <DropdownMenuItem onSelect={() => setNewDeal(true)}><Plus /> New deal</DropdownMenuItem>}
                                    {/* @perm portal.users.manage · the portal account belongs to the contact's company and uses the contact's email */}
                                    {p.can("portal.users.manage") && (
                                        <DropdownMenuItem disabled={!c.company || !c.email || !!c.archived_at} onSelect={() => setInvite(true)}>
                                            <UserPlus /> Invite to client portal
                                            {(!c.company || !c.email) && <span className="ml-auto pl-2 text-xs text-muted-foreground">{!c.company ? "needs a company" : "needs an email"}</span>}
                                        </DropdownMenuItem>
                                    )}
                                    {p.can("crm.contacts.archive") && (c.archived_at
                                        ? <DropdownMenuItem onSelect={() => restore.mutate(c.id)}><ArchiveRestore /> Restore</DropdownMenuItem>
                                        : <DropdownMenuItem onSelect={() => setConfirm("archive")}><Archive /> Archive</DropdownMenuItem>)}
                                    {p.can("crm.contacts.delete") && <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setConfirm("delete")}><Trash2 /> Delete</DropdownMenuItem>}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </>
                }
            />
            <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
                <Tabs value={tab} onValueChange={(t) => setSp((prev) => { const n = new URLSearchParams(prev); n.set("tab", t); return n; }, { replace: true })} className="min-w-0">
                    <TabsList className="scrollbar-none w-full justify-start overflow-x-auto">
                        <TabsTrigger value="activity">Activity</TabsTrigger>
                        {p.can("crm.deals.read") && <TabsTrigger value="deals">Deals ({c.summary.deals})</TabsTrigger>}
                        {p.can("tasks.tasks.read") && <TabsTrigger value="tasks">Tasks</TabsTrigger>}
                        {p.can("projects.projects.read") && <TabsTrigger value="projects">Projects</TabsTrigger>}
                        {p.can("proposals.proposals.read") && <TabsTrigger value="proposals">Proposals</TabsTrigger>}
                        {p.can("contracts.contracts.read") && <TabsTrigger value="contracts">Contracts</TabsTrigger>}
                        {p.can("finance.invoices.read") && <TabsTrigger value="billing">Billing</TabsTrigger>}
                        {p.can("support.tickets.read") && <TabsTrigger value="tickets">Tickets</TabsTrigger>}
                        {p.can("documents.vault.read") && <TabsTrigger value="vault">Vault</TabsTrigger>}
                        <TabsTrigger value="notes">Notes</TabsTrigger>
                    </TabsList>
                    <TabsContent value="activity" className="mt-4"><RecordActivities link={{ contact_id: c.id, ...(c.company_id && { company_id: c.company_id }) }} /></TabsContent>
                    <TabsContent value="deals" className="mt-4">
                        <Can permission="crm.deals.create">
                            <div className="mb-2 flex justify-end"><Button size="sm" variant="outline" onClick={() => setNewDeal(true)}><Plus /> Deal</Button></div>
                        </Can>
                        <DataTable columns={dealCols} data={deals.data?.data} rowKey={(x) => x.id} loading={deals.isFetching} error={deals.error} onRetry={() => deals.refetch()} rowHref={(x) => Routes.crm.deal(x.id)} empty={{ icon: Handshake, title: "No deals with this contact" }} />
                    </TabsContent>
                    <TabsContent value="tasks" className="mt-4"><CustomerTasksTab link={{ entity_type: "CRM_CONTACT", entity_id: c.id }} recordName={name} /></TabsContent>
                    <TabsContent value="projects" className="mt-4"><CustomerProjectsTab company={company} viaCompany /></TabsContent>
                    <TabsContent value="proposals" className="mt-4"><CustomerProposalsTab company={company} contactId={c.id} viaCompany /></TabsContent>
                    <TabsContent value="contracts" className="mt-4"><CustomerContractsTab company={company} viaCompany /></TabsContent>
                    <TabsContent value="billing" className="mt-4"><CustomerBillingTab company={company} viaCompany /></TabsContent>
                    <TabsContent value="tickets" className="mt-4"><CustomerTicketsTab contactId={c.id} createDefaults={{ company: c.company ? { id: c.company.id, name: c.company.name } : null, requester: { name, email: c.email, contact_id: c.id } }} /></TabsContent>
                    <TabsContent value="vault" className="mt-4"><ContactVaultTab contactId={c.id} contactName={name} /></TabsContent>
                    <TabsContent value="notes" className="mt-4"><NotesPanel entityType="CRM_CONTACT" entityId={c.id} /></TabsContent>
                </Tabs>
                <div className="space-y-4">
                    <Panel title="Details">
                        <KeyValueList
                            columns={1}
                            items={[
                                { label: "Email", value: c.email },
                                { label: "Phone", value: c.phone },
                                { label: "Mobile", value: c.mobile },
                                { label: "Country", value: c.country ? countryName(c.country) : null },
                                { label: "LinkedIn", value: c.linkedin_url && <a href={c.linkedin_url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">{c.linkedin_url.replace(/^https?:\/\/(www\.)?/, "")}</a> },
                                { label: "Roles", value: c.roles.length ? c.roles.map((r) => getDropdownOptionLabel(ContactRoleFormOptions, r)).join(", ") : null },
                                { label: "Lifecycle", value: c.lifecycle_stage?.name },
                                {
                                    label: "Owner",
                                    // Saves on change (optimistic); needs crm.contacts.assign.
                                    value: p.can("crm.contacts.assign")
                                        ? <MemberSelect value={c.owner_membership_id} className="h-8" onChange={(id, owner) => id && update.mutate({ id: c.id, owner_membership_id: id, optimistic: { owner } })} />
                                        : <MemberChip member={c.owner} />,
                                },
                                { label: "Email consent", value: c.consent?.email ? "Yes" : "No" },
                                { label: "Added", value: formatDateTime(c.created_at) },
                            ]}
                        />
                        {(c.description || canEdit) && (
                            <div className="mt-3 border-t border-border pt-3">
                                <MarkdownField value={c.description} canEdit={canEdit} rows={5} onSave={(description) => update.mutateAsync({ id: c.id, description })} />
                            </div>
                        )}
                    </Panel>
                    <CustomFieldsPanel entityType="CRM_CONTACT" values={c.custom_fields} />
                    <Panel title="Tags"><TagEditor entityType="CRM_CONTACT" entityId={c.id} tags={c.tags} canEdit={p.can("crm.contacts.update")} /></Panel>
                </div>
            </div>
            <ContactFormDialog open={editing} onOpenChange={setEditing} contact={c} />
            {c.company && <InviteDialog open={invite} onOpenChange={setInvite} company={{ id: c.company.id, name: c.company.name }} contactId={c.id} />}
            <DealFormDialog open={newDeal} onOpenChange={setNewDeal} defaults={{ company: c.company ? { id: c.company.id, name: c.company.name } : null, contact: c }} />
            <ConfirmationDialog
                isOpen={confirm === "archive"}
                onClose={() => setConfirm(null)}
                title={`Archive ${name}?`}
                description="Archived contacts are hidden from lists and pickers."
                confirmText="Archive"
                onConfirm={() => { archive.mutate(c.id); setConfirm(null); }}
            />
            <ConfirmationDialog
                isOpen={confirm === "delete"}
                onClose={() => setConfirm(null)}
                title={`Move ${name} to the trash?`}
                description="You can restore the contact from the CRM trash. After the trash period it is deleted permanently with its notes."
                confirmText="Move to trash"
                variant="destructive"
                onConfirm={() => { del.mutate(c.id); navigate(Routes.crm.contacts); }}
            />
        </Page>
    );
}
