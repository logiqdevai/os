import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ListChecks, Plus } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { formatDate, personName } from "@/lib/format";
import { WikiChecklistKindFilterOptions, WikiChecklistKindFormOptions, WikiChecklistRunStatusFilterOptions } from "@/config/constants/dropdowns/docs/docs.options";
import { useChecklistRuns, useChecklists, useCreateChecklist } from "@/features/docs/hooks/use-docs";
import type { WikiChecklist, WikiChecklistKind, WikiChecklistRun } from "@/features/docs/interfaces/docs.interfaces";
import { ChecklistKindBadge, DocsStatusBadge } from "@/components/docs/docs-ui";
import { MemberCell } from "@/components/ui/member-avatar";
import { runRecordTypeLabel, runSubjectTitle } from "@/pages/docs/components/checklist-run-record";
import { ArchivedFilterOptions } from "@/config/constants/dropdowns/shared/archived-filter.options";
import { Routes } from "@/routes/routes";
import { compactStrings } from "@/lib/utils";

/**
 * /docs/checklists?tab=templates|runs&archived= — checklists and their runs; a run is for a member, a record (customer, contact, deal, project, contract) or both (15 §3, §7)
 * @perm VIEW docs.pages.read · manage docs.checklists.manage
 * @api GET /docs/checklists · POST /docs/checklists · GET /docs/runs
 */
export default function ChecklistsPage() {
    const navigate = useNavigate();
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams();
    const tab = filters.tab ?? "checklists";
    const listParams = { ...params };
    delete listParams.tab;
    const checklists = useChecklists(tab === "checklists" ? listParams : { limit: 1 });
    const runs = useChecklistRuns(tab === "runs" ? listParams : { limit: 1 });
    const canManage = usePermission("docs.checklists.manage");
    const [open, setOpen] = useState(false);

    const checklistColumns: DataTableColumn<WikiChecklist>[] = [
        { key: "name", header: "Checklist", cell: (c) => <div className="min-w-0"><div className="truncate font-medium text-foreground">{c.name}</div>{c.description && <div className="truncate text-xs text-muted-foreground">{c.description}</div>}</div> },
        { key: "kind", header: "Kind", cell: (c) => <ChecklistKindBadge checklist={c} /> },
        { key: "items", header: "Items", cell: (c) => <span className="tabular">{c._count?.items ?? 0}</span>, hideBelow: "sm" },
        { key: "runs", header: "Runs", cell: (c) => <span className="tabular">{c._count?.runs ?? 0}</span>, hideBelow: "md" },
        { key: "active", header: "Status", cell: (c) => (c.archived_at ? <Badge variant="warning">Archived</Badge> : c.is_active ? <Badge variant="success">Active</Badge> : <Badge variant="neutral">Inactive</Badge>), hideBelow: "md" },
    ];
    const runColumns: DataTableColumn<WikiChecklistRun>[] = [
        {
            key: "subject", header: "For", cell: (r) => r.record
                ? <div className="min-w-0"><div className="truncate font-medium text-foreground">{runSubjectTitle(r.record, null)}</div><div className="truncate text-xs text-muted-foreground">{compactStrings([runRecordTypeLabel(r.record.entity_type), r.subject && personName(r.subject.user), r.checklist.name]).join(" · ")}</div></div>
                : r.subject ? <MemberCell person={r.subject.user} subtitle={r.checklist.name} size="sm" /> : <span className="text-muted-foreground">{r.checklist.name}</span>,
        },
        { key: "progress", header: "Progress", cell: (r) => <div className="flex min-w-24 items-center gap-2"><Progress value={r.progress_percent} className="h-1.5" /><span className="text-xs tabular text-muted-foreground">{r.progress_percent}%</span></div> },
        { key: "status", header: "Status", cell: (r) => <DocsStatusBadge status={r.status} />, hideBelow: "sm" },
        { key: "due", header: "Due", cell: (r) => (r.due_at ? formatDate(r.due_at) : "—"), hideBelow: "md" },
    ];

    return (
        <Page>
            <PageHeader title="Checklists" description="Repeatable steps for onboarding, client work, releases, reviews and more, linked to the right pages and forms." actions={canManage && <Button onClick={() => setOpen(true)}><Plus /> New checklist</Button>} />
            <Tabs value={tab} onValueChange={(v) => setFilter("tab", v === "checklists" ? null : v)}>
                <TabsList className="mb-4">
                    <TabsTrigger value="checklists">Checklists</TabsTrigger>
                    <TabsTrigger value="runs">Runs</TabsTrigger>
                </TabsList>
                <TabsContent value="checklists">
                    <TableToolbar search={search} onSearch={setSearch} placeholder="Search checklists…">
                        <Select value={filters.kind ?? "all"} onValueChange={(v) => setFilter("kind", v)}>
                            <SelectTrigger className="h-8 w-full sm:w-48" aria-label="Filter by kind"><SelectValue /></SelectTrigger>
                            <SelectContent>{WikiChecklistKindFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={filters.archived === "true" ? "archived" : "active"} onValueChange={(v) => setFilter("archived", v === "archived" ? "true" : null)}>
                            <SelectTrigger className="h-8 w-full sm:w-28" aria-label="Archived"><SelectValue /></SelectTrigger>
                            <SelectContent>{ArchivedFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                    </TableToolbar>
                    <DataTable columns={checklistColumns} data={checklists.data?.data} rowKey={(c) => c.id} loading={checklists.isFetching} error={checklists.error} onRetry={() => checklists.refetch()} pagination={checklists.data?.pagination} onPageChange={setPage} rowHref={(c) => Routes.docs.checklist(c.id)} empty={{ icon: ListChecks, title: "No checklists yet", description: "Create a checklist for onboarding, a release, a client kickoff or any repeatable process." }} />
                </TabsContent>
                <TabsContent value="runs">
                    <TableToolbar>
                        <Select value={filters.status ?? "all"} onValueChange={(v) => setFilter("status", v)}>
                            <SelectTrigger className="h-8 w-full sm:w-40" aria-label="Filter by status"><SelectValue /></SelectTrigger>
                            <SelectContent>{WikiChecklistRunStatusFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                    </TableToolbar>
                    <DataTable columns={runColumns} data={runs.data?.data} rowKey={(r) => r.id} loading={runs.isFetching} error={runs.error} onRetry={() => runs.refetch()} pagination={runs.data?.pagination} onPageChange={setPage} rowHref={(r) => Routes.docs.checklistRun(r.id)} empty={{ icon: ListChecks, title: "No runs", description: "Start a checklist for a member, customer or project from the checklist page." }} />
                </TabsContent>
            </Tabs>
            <NewChecklistDialog open={open} onOpenChange={setOpen} onCreated={(id) => navigate(Routes.docs.checklist(id))} />
        </Page>
    );
}

const KINDS = WikiChecklistKindFormOptions.map((o) => o.id) as [WikiChecklistKind, ...WikiChecklistKind[]];
const schema = z.object({ name: z.string().trim().min(1, "Required").max(160), kind: z.enum(KINDS), kind_label: z.string().trim().max(60).optional(), description: z.string().max(2000).optional() })
    .refine((v) => v.kind !== "OTHER" || !!v.kind_label, { path: ["kind_label"], message: "Name the kind" });

function NewChecklistDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
    const create = useCreateChecklist();
    const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { name: "", kind: "ONBOARDING", kind_label: "", description: "" } });
    const kind = form.watch("kind");
    const submit = form.handleSubmit((v) => create.mutate({ name: v.name, kind: v.kind, kind_label: v.kind === "OTHER" ? v.kind_label : undefined, description: v.description || undefined, items: [] }, {
        onSuccess: (c) => { onOpenChange(false); form.reset(); onCreated(c.id); },
    }));
    return (
        <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-md">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader><DialogTitle>New checklist</DialogTitle><DialogDescription>You add the items on the next screen.</DialogDescription></DialogHeader>
                        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input autoFocus placeholder="Developer onboarding" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="kind" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Kind</FormLabel>
                                <Select value={field.value} onValueChange={field.onChange}>
                                    <FormControl><SelectTrigger aria-label="Kind"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent>{WikiChecklistKindFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                                {(kind === "ONBOARDING" || kind === "OFFBOARDING") && <FormDescription>Starts by itself when a member joins or leaves.</FormDescription>}
                            </FormItem>
                        )} />
                        {kind === "OTHER" && <FormField control={form.control} name="kind_label" render={({ field }) => (<FormItem><FormLabel>Kind name</FormLabel><FormControl><Input autoFocus placeholder="Office move" {...field} /></FormControl><FormMessage /></FormItem>)} />}
                        <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea rows={2} {...field} /></FormControl></FormItem>)} />
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={create.isPending}>Cancel</Button>
                            <Button type="submit" loading={create.isPending}>Create</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
