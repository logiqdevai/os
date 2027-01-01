import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, ArchiveRestore, ArrowRightCircle, FilePlus2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Page, PageHeader, KeyValueList } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import { Can } from "@/components/access/can";
import { usePermissions } from "@/hooks/use-permission";
import { InlineText } from "@/components/ui/inline-edit";
import { MarkdownField } from "@/components/ui/markdown-field";
import { formatDate, formatDateTime } from "@/lib/format";
import { countryName } from "@/lib/locale-codes.utils";
import { useArchiveLead, useDeleteLead, useLead, useRestoreLead, useSetLeadStatus, useUpdateLead } from "@/features/crm/leads/hooks/use-leads";
import { leadLostSchema, type LeadLostValues } from "@/features/crm/leads/validation-schemas/leads.schema";
import { useCrmSettings } from "@/features/crm/settings/hooks/use-crm-settings";
import { contactName } from "@/features/crm/common/interfaces/crm-common.interfaces";
import { MemberChip, Money, Panel, RecordLink, ToneBadge } from "@/components/crm/crm-ui";
import { LeadFormDialog } from "@/pages/crm/components/lead-form-dialog";
import { MemberSelect } from "@/components/crm/crm-pickers";
import { RecordActivities } from "@/pages/crm/components/activity-items";
import { NotesPanel } from "@/pages/crm/components/notes-panel";
import { TagEditor } from "@/components/crm/tag-editor";
import { LeadConvertDialog } from "./components/lead-convert-dialog";
import { CustomFieldsPanel } from "@/pages/crm/components/custom-fields";
import { IndustryOptions } from "@/config/constants/dropdowns/shared/industry.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { RunWorkflowButton } from "@/components/automation/run-workflow-button";
import { Routes } from "@/routes/routes";

/**
 * Lead page (mockup `lead`).
 * @route /crm/leads/:leadId?tab=activity|notes
 * @perm VIEW crm.leads.read · edit/status crm.leads.update · convert crm.leads.convert · archive crm.leads.archive · delete crm.leads.delete
 *   · Create proposal: crm.leads.convert + crm.deals.create + proposals.proposals.create (converted lead: proposals.proposals.create)
 * @api GET /crm/leads/:id · POST /crm/leads/:id/status · POST /crm/leads/:id/convert
 */
export default function LeadDetailPage() {
    const { leadId } = useParams();
    const navigate = useNavigate();
    const [sp, setSp] = useSearchParams();
    const tab = sp.get("tab") ?? "activity";
    const lead = useLead(leadId);
    const settings = useCrmSettings();
    const p = usePermissions();
    const setStatus = useSetLeadStatus();
    const archive = useArchiveLead();
    const restore = useRestoreLead();
    const update = useUpdateLead();
    const del = useDeleteLead();
    const [editing, setEditing] = useState(false);
    const [converting, setConverting] = useState(false);
    // Kept after closing so the dialog does not change its title while it animates out.
    const [convertIntent, setConvertIntent] = useState<"convert" | "proposal">("convert");
    const startConvert = (intent: "convert" | "proposal") => { setConvertIntent(intent); setConverting(true); };
    const [lostStatusId, setLostStatusId] = useState<string | null>(null);
    const [confirm, setConfirm] = useState<"archive" | "delete" | null>(null);
    const lostForm = useForm<LeadLostValues>({ resolver: zodResolver(leadLostSchema), defaultValues: { lost_reason_id: "" } });
    useEffect(() => { if (lostStatusId) lostForm.reset({ lost_reason_id: "", lost_reason: "" }); }, [lostStatusId, lostForm]);

    if (lead.isPending) return <PageSkeleton />;
    if (lead.error) return <Page><ErrorState error={lead.error} onRetry={() => lead.refetch()} /></Page>;
    const l = lead.data;
    const converted = !!l.converted_at;
    const statuses = settings.data?.lead_statuses.filter((s) => !s.is_converted) ?? [];
    const canEdit = p.can("crm.leads.update");
    const statusRef = (id: string) => {
        const s = settings.data?.lead_statuses.find((x) => x.id === id);
        return s ? { id: s.id, name: s.name, color: s.color ?? null, is_converted: !!s.is_converted, is_lost: !!s.is_lost } : undefined;
    };

    // Optimistic: the status badge changes at once; a refusal rolls back and toasts.
    const pickStatus = (id: string) => {
        const s = statuses.find((x) => x.id === id);
        if (!s || id === l.status_id) return;
        if (s.is_lost) setLostStatusId(id);
        else setStatus.mutate({ id: l.id, status_id: id, status: statusRef(id) });
    };

    return (
        <Page width="wide">
            <PageHeader
                back={{ to: Routes.crm.leads, label: "Leads" }}
                title={<InlineText value={l.name} aria-label="Lead name" fit disabled={!canEdit} onSave={(name) => update.mutate({ id: l.id, name })} />}
                documentTitle={l.name}
                meta={<>{l.status && <ToneBadge tone={l.status.color}>{l.status.name}</ToneBadge>}{l.archived_at && <Badge variant="warning">Archived</Badge>}</>}
                description={[l.company?.name ?? l.company_name, l.contact?.first_name ? contactName(l.contact) : l.contact_name].filter(Boolean).join(" · ") || undefined}
                actions={
                    <>
                        <RunWorkflowButton entityType="CRM_LEAD" entityId={l.id} size="sm" />
                        {!converted && p.can("crm.leads.update") && (
                            <Select value={l.status_id ?? undefined} onValueChange={pickStatus}>
                                <SelectTrigger className="h-8 w-40" aria-label="Lead status"><SelectValue placeholder="Set status" /></SelectTrigger>
                                <SelectContent>{statuses.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                            </Select>
                        )}
                        {/* A proposal needs a company and a deal: an open lead is converted first, a converted one uses its deal. */}
                        {!converted && p.can("crm.leads.convert") && p.can("crm.deals.create") && p.can("proposals.proposals.create") && <Button variant="outline" onClick={() => startConvert("proposal")}><FilePlus2 /> Create proposal</Button>}
                        {converted && l.converted_deal && p.can("proposals.proposals.create") && (
                            <Button asChild variant="outline"><Link to={`${Routes.proposals.newProposal}?${new URLSearchParams({ deal: l.converted_deal.id, ...(l.converted_company && { company: l.converted_company.id }), ...(l.converted_contact && { contact: l.converted_contact.id }) })}`}><FilePlus2 /> Create proposal</Link></Button>
                        )}
                        {!converted && <Can permission="crm.leads.convert"><Button onClick={() => startConvert("convert")}><ArrowRightCircle /> Convert</Button></Can>}
                        <Can permission="crm.leads.update"><Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit</Button></Can>
                        {(p.can("crm.leads.archive") || p.can("crm.leads.delete")) && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {p.can("crm.leads.archive") && (l.archived_at
                                        ? <DropdownMenuItem onSelect={() => restore.mutate(l.id)}><ArchiveRestore /> Restore</DropdownMenuItem>
                                        : <DropdownMenuItem onSelect={() => setConfirm("archive")}><Archive /> Archive</DropdownMenuItem>)}
                                    {p.can("crm.leads.delete") && <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setConfirm("delete")}><Trash2 /> Delete</DropdownMenuItem>}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </>
                }
            />

            {converted && (
                <div className="mb-4 rounded-lg border border-border bg-success-soft p-3 text-[13px] text-foreground">
                    Converted {formatDate(l.converted_at)}
                    {l.converted_deal && <> · deal <RecordLink to={Routes.crm.deal(l.converted_deal.id)} className="font-medium">{l.converted_deal.name}</RecordLink></>}
                    {l.converted_company && <> · company <RecordLink to={Routes.crm.company(l.converted_company.id)} className="font-medium">{l.converted_company.name}</RecordLink></>}
                    {l.converted_contact && <> · contact <RecordLink to={Routes.crm.contact(l.converted_contact.id)} className="font-medium">{contactName(l.converted_contact)}</RecordLink></>}
                </div>
            )}

            <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
                <Tabs value={tab} onValueChange={(t) => setSp((prev) => { const n = new URLSearchParams(prev); n.set("tab", t); return n; }, { replace: true })} className="min-w-0">
                    <TabsList>
                        <TabsTrigger value="activity">Activity</TabsTrigger>
                        <TabsTrigger value="notes">Notes</TabsTrigger>
                    </TabsList>
                    <TabsContent value="activity" className="mt-4"><RecordActivities link={{ lead_id: l.id }} /></TabsContent>
                    <TabsContent value="notes" className="mt-4"><NotesPanel entityType="CRM_LEAD" entityId={l.id} /></TabsContent>
                </Tabs>
                <div className="space-y-4">
                    <Panel title="Details">
                        <KeyValueList
                            columns={1}
                            items={[
                                { label: "Email", value: l.email && <a href={`mailto:${l.email}`} className="underline-offset-2 hover:underline">{l.email}</a> },
                                { label: "Phone", value: l.phone },
                                { label: "Website", value: l.website },
                                { label: "Country", value: l.country ? countryName(l.country) : null },
                                { label: "Industry", value: l.industry ? getDropdownOptionLabel(IndustryOptions, l.industry) : null },
                                { label: "Estimated value", value: l.estimated_value === null && !l.financials_hidden ? null : <Money value={l.estimated_value} currency={l.currency} /> },
                                { label: "Score", value: l.manual_score ?? l.lead_score },
                                { label: "Source", value: l.lead_source?.name },
                                {
                                    label: "Owner",
                                    // Saves on change (optimistic); needs crm.leads.assign.
                                    value: p.can("crm.leads.assign")
                                        ? <MemberSelect value={l.owner_membership_id} className="h-8" onChange={(id, owner) => id && update.mutate({ id: l.id, owner_membership_id: id, optimistic: { owner } })} />
                                        : <MemberChip member={l.owner} />,
                                },
                                ...(l.loss_reason ? [{ label: "Lost reason", value: [l.loss_reason.name, l.lost_reason].filter(Boolean).join(" — ") }] : []),
                            ]}
                        />
                        {(l.description || canEdit) && (
                            <div className="mt-3 border-t border-border pt-3">
                                <MarkdownField value={l.description} canEdit={canEdit} rows={5} onSave={(description) => update.mutateAsync({ id: l.id, description })} />
                            </div>
                        )}
                    </Panel>
                    <CustomFieldsPanel entityType="CRM_LEAD" values={l.custom_fields} />
                    <Panel title="Tags"><TagEditor entityType="CRM_LEAD" entityId={l.id} tags={l.tags} canEdit={p.can("crm.leads.update")} /></Panel>
                    <p className="px-1 text-xs text-muted-foreground">Created {formatDateTime(l.created_at)}</p>
                </div>
            </div>

            <LeadFormDialog open={editing} onOpenChange={setEditing} lead={l} />
            <LeadConvertDialog leadId={l.id} open={converting} then={convertIntent === "proposal" ? "proposal" : undefined} onOpenChange={setConverting} />
            <Dialog open={!!lostStatusId} onOpenChange={(o) => !o && setLostStatusId(null)}>
                <DialogContent className="sm:max-w-md">
                    <Form {...lostForm}>
                        <form className="space-y-4" onSubmit={lostForm.handleSubmit((v) => { if (!lostStatusId) return; setStatus.mutate({ id: l.id, status_id: lostStatusId, status: statusRef(lostStatusId), lost_reason_id: v.lost_reason_id, lost_reason: v.lost_reason || undefined }); setLostStatusId(null); })}>
                            <DialogHeader>
                                <DialogTitle>Mark lead lost</DialogTitle>
                                <DialogDescription>Pick a reason for reporting.</DialogDescription>
                            </DialogHeader>
                            <FormField control={lostForm.control} name="lost_reason_id" render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Reason</FormLabel>
                                    <Select value={field.value || undefined} onValueChange={field.onChange}>
                                        <FormControl><SelectTrigger aria-label="Loss reason"><SelectValue placeholder="Choose a reason" /></SelectTrigger></FormControl>
                                        <SelectContent>{settings.data?.loss_reasons.filter((r) => r.applies_to !== "DEAL").map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )} />
                            <FormField control={lostForm.control} name="lost_reason" render={({ field }) => (
                                <FormItem><FormLabel>Details</FormLabel><FormControl><Textarea rows={3} {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <DialogFooter>
                                <Button type="button" variant="ghost" onClick={() => setLostStatusId(null)}>Cancel</Button>
                                <Button type="submit" variant="destructive">Mark lost</Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>
            <ConfirmationDialog
                isOpen={confirm === "archive"}
                onClose={() => setConfirm(null)}
                title={`Archive ${l.name}?`}
                description="Archived leads are hidden from lists. You can restore them later."
                confirmText="Archive"
                onConfirm={() => { archive.mutate(l.id); navigate(Routes.crm.leads); }}
            />
            <ConfirmationDialog
                isOpen={confirm === "delete"}
                onClose={() => setConfirm(null)}
                title={`Move ${l.name} to the trash?`}
                description="You can restore the lead from the CRM trash. After the trash period it is deleted permanently with its activities and notes."
                confirmText="Move to trash"
                variant="destructive"
                onConfirm={() => { del.mutate(l.id); navigate(Routes.crm.leads); }}
            />
        </Page>
    );
}
