import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, ArchiveRestore, Building2, ChevronDown, GitMerge, Layers, Tags, UserCog, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { DataTableColumn } from "@/components/ui/data-table";
import { usePermissions } from "@/hooks/use-permission";
import { toast } from "@/hooks/use-toast";
import { CompanyTypeFormOptions } from "@/config/constants/dropdowns/crm/company-type-form.options";
import { useBulkAction } from "@/features/crm/bulk/hooks/use-bulk";
import { useCrmMembers, useCrmSettings } from "@/features/crm/settings/hooks/use-crm-settings";
import { useTags } from "@/features/crm/tags/hooks/use-tags";
import { usePipelines } from "@/features/crm/pipelines/hooks/use-pipelines";
import type { BulkAction, BulkActionDto, BulkEntity, BulkResult } from "@/features/crm/bulk/interfaces/bulk.interfaces";
import type { TagRef } from "@/features/crm/common/interfaces/crm-common.interfaces";
import { memberLabel } from "@/components/crm/crm-ui";
import { Routes } from "@/routes/routes";

const RES: Record<BulkEntity, string> = { CRM_COMPANY: "companies", CRM_CONTACT: "contacts", CRM_LEAD: "leads", CRM_DEAL: "deals" };

/** Selection of rows on the current page; cleared when the page or filters change. */
export function useRowSelection(resetKey: string) {
    const [selected, setSelected] = useState<Set<string>>(new Set());
    useEffect(() => setSelected(new Set()), [resetKey]);
    return {
        selected,
        toggle: (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }),
        setAll: (ids: string[], on: boolean) => setSelected(on ? new Set(ids) : new Set()),
        clear: () => setSelected(new Set()),
    };
}

/** Checkbox column for DataTable (row click ignores checkboxes). Hidden when the caller can't run any bulk action. */
export function selectionColumn<T extends { id: string }>(sel: ReturnType<typeof useRowSelection>, rows: T[] | undefined): DataTableColumn<T> {
    const ids = rows?.map((r) => r.id) ?? [];
    const all = ids.length > 0 && ids.every((id) => sel.selected.has(id));
    const some = ids.some((id) => sel.selected.has(id));
    return {
        key: "_select",
        header: <Checkbox aria-label="Select all on this page" checked={all ? true : some ? "indeterminate" : false} onCheckedChange={(c) => sel.setAll(ids, !!c)} />,
        cell: (r) => <Checkbox aria-label="Select row" checked={sel.selected.has(r.id)} onCheckedChange={() => sel.toggle(r.id)} />,
        className: "w-8 pr-0",
        headerClassName: "w-8 pr-0",
    };
}

/** Whether the caller holds any key a bulk action on this entity needs. */
export function useCanBulk(entity: BulkEntity) {
    const p = usePermissions();
    const r = RES[entity];
    return p.canAny(`crm.${r}.update`, `crm.${r}.assign`, `crm.${r}.archive`, `crm.${r}.merge`, ...(entity === "CRM_DEAL" ? ["crm.deals.change_stage"] : []));
}

/** Archive confirmation, or a lost stage / status that still needs its reason. */
type BulkDialogState = { action: BulkAction; title: string; value?: string } | null;

type MenuOption = { id: string; label: string; lost?: boolean };

/** One bulk action as a dropdown: picking an option applies it to the selection right away. */
function ActionMenu({ icon: Icon, label, options, loading, onPick }: { icon?: typeof Layers; label: string; options: MenuOption[] | undefined; loading?: boolean; onPick: (o: MenuOption) => void }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" disabled={loading}>{Icon && <Icon />} {label} <ChevronDown className="opacity-60" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-56 overflow-y-auto">
                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">{label}</DropdownMenuLabel>
                {!options ? <DropdownMenuItem disabled>Loading…</DropdownMenuItem> : !options.length ? <DropdownMenuItem disabled>Nothing to choose</DropdownMenuItem> : options.map((o) => (
                    <DropdownMenuItem key={o.id} onSelect={() => onPick(o)}>{o.label}</DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/**
 * Bar shown above a list when rows are selected (mockup `bulk-assign`, 02 §20). Every action is a dropdown that applies on
 * pick; "Tags" ticks the tags all selected rows have (dash: some) and adds / removes one per click. Archive and a lost
 * stage / status still open a small dialog (confirmation, reason). Each record is checked by the API (permission + scope);
 * partial failures are listed.
 * @api POST /crm/bulk {entity_type, ids, action, …}
 * @mcp crm_records_bulk_update
 */
export function BulkActionBar({ entity, sel, archived, rows }: { entity: BulkEntity; sel: ReturnType<typeof useRowSelection>; archived?: boolean; /** Rows of the page, for the tags the selection already has. */ rows?: { id: string; tags?: TagRef[] }[] }) {
    const p = usePermissions();
    const navigate = useNavigate();
    const run = useBulkAction();
    const [dialog, setDialog] = useState<BulkDialogState>(null);
    const [failures, setFailures] = useState<BulkResult["failed"] | null>(null);
    const r = RES[entity];
    const ids = [...sel.selected];
    const on = ids.length > 0;
    const canUpdate = p.can(`crm.${r}.update`);
    // Option lists load only while something is selected.
    const members = useCrmMembers(on && p.can(`crm.${r}.assign`));
    const tags = useTags(entity, on && canUpdate);
    const settings = useCrmSettings(false, on);
    const pipelines = usePipelines();
    if (!on) return null;

    const exec = (dto: Omit<BulkActionDto, "entity_type" | "ids">, label: string) =>
        run.mutate({ entity_type: entity, ids, ...dto }, {
            onSuccess: (res) => {
                setDialog(null);
                if (res.failed.length) {
                    setFailures(res.failed);
                    // Partial failure: the only toast here (the failed rows stay selected and are listed).
                    toast({ variant: "destructive", title: `${label}: ${res.succeeded.length} of ${res.requested} done`, description: `${res.failed.length} could not be changed.` });
                    sel.setAll(res.failed.map((f) => f.id), true);
                } else {
                    sel.clear(); // the refreshed list shows the change
                }
            },
        });

    const canMerge = ids.length >= 2 && ids.length <= 5 && p.can(`crm.${r}.merge`);
    const pick = (action: Exclude<BulkAction, "archive" | "restore" | "add_tag" | "remove_tag">, title: string) => (o: MenuOption) => {
        if (o.lost) return setDialog({ action, title, value: o.id }); // asks for the loss reason first
        exec({ action, [FIELD[action]]: o.id }, `${title}: ${o.label}`);
    };
    // Tags: how many of the selected rows (on this page) carry each tag.
    const selectedRows = rows?.filter((x) => sel.selected.has(x.id)) ?? [];
    const tagCount = (id: string) => selectedRows.filter((x) => x.tags?.some((t) => t.id === id)).length;
    const lists = options(entity, { members: members.data, settings: settings.data, pipelines: pipelines.data });
    return (
        <>
            <div className="sticky top-0 z-10 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 shadow-sm" role="toolbar" aria-label="Bulk actions">
                <span className="text-[13px] font-medium text-foreground tabular">{ids.length} selected</span>
                <div className="flex flex-wrap gap-1.5 sm:ml-2">
                    {p.can(`crm.${r}.assign`) && <ActionMenu icon={UserCog} label="Owner" options={lists.assign} loading={run.isPending} onPick={pick("assign", "Owner")} />}
                    {canUpdate && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button size="sm" variant="outline" disabled={run.isPending}><Tags /> Tags <ChevronDown className="opacity-60" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="max-h-80 w-56 overflow-y-auto">
                                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Tick to add, untick to remove</DropdownMenuLabel>
                                {!tags.data ? <DropdownMenuItem disabled>Loading…</DropdownMenuItem> : !tags.data.length ? <DropdownMenuItem disabled>No tags yet</DropdownMenuItem> : tags.data.map((t) => {
                                    const n = tagCount(t.id);
                                    const all = selectedRows.length > 0 && n === selectedRows.length;
                                    return (
                                        <DropdownMenuCheckboxItem
                                            key={t.id}
                                            checked={all ? true : n > 0 ? "indeterminate" : false}
                                            onSelect={(e) => e.preventDefault()}
                                            onCheckedChange={() => exec({ action: all ? "remove_tag" : "add_tag", tag_id: t.id }, `${all ? "Remove" : "Add"} tag ${t.name}`)}
                                        >
                                            {t.name}
                                        </DropdownMenuCheckboxItem>
                                    );
                                })}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    {entity === "CRM_LEAD" && p.can("crm.leads.update") && <ActionMenu icon={Layers} label="Status" options={lists.set_status} loading={run.isPending} onPick={pick("set_status", "Status")} />}
                    {entity === "CRM_DEAL" && p.can("crm.deals.change_stage") && <ActionMenu icon={Layers} label="Stage" options={lists.set_stage} loading={run.isPending} onPick={pick("set_stage", "Stage")} />}
                    {(entity === "CRM_COMPANY" || entity === "CRM_CONTACT") && canUpdate && <ActionMenu icon={Layers} label="Lifecycle" options={lists.set_lifecycle} loading={run.isPending} onPick={pick("set_lifecycle", "Lifecycle")} />}
                    {entity === "CRM_COMPANY" && canUpdate && <ActionMenu icon={Building2} label="Type" options={lists.set_type} loading={run.isPending} onPick={pick("set_type", "Type")} />}
                    {p.can(`crm.${r}.archive`) && (archived
                        ? <Button size="sm" variant="outline" loading={run.isPending} onClick={() => exec({ action: "restore" }, "Restore")}><ArchiveRestore /> Restore</Button>
                        : <Button size="sm" variant="outline" onClick={() => setDialog({ action: "archive", title: `Archive ${ids.length} record${ids.length === 1 ? "" : "s"}?` })}><Archive /> Archive</Button>)}
                    {canMerge && <Button size="sm" variant="outline" onClick={() => navigate(Routes.crm.merge(entity, ids))}><GitMerge /> Merge</Button>}
                </div>
                <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label="Clear selection" onClick={sel.clear}><X /></Button>
            </div>
            <BulkDialog entity={entity} dialog={dialog} count={ids.length} pending={run.isPending} onClose={() => setDialog(null)} onRun={exec} />
            <Dialog open={!!failures} onOpenChange={(o) => !o && setFailures(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader><DialogTitle>Some records were not changed</DialogTitle><DialogDescription>They stay selected so you can retry or review them.</DialogDescription></DialogHeader>
                    <ul className="max-h-64 space-y-1 overflow-y-auto text-[13px]">
                        {failures?.map((f) => <li key={f.id} className="rounded-md border border-border px-2 py-1"><span className="text-danger">{f.reason}</span></li>)}
                    </ul>
                    <DialogFooter><Button variant="ghost" onClick={() => setFailures(null)}>Close</Button></DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

const FIELD = { assign: "owner_membership_id", set_status: "status_id", set_stage: "stage_id", set_lifecycle: "lifecycle_stage_id", set_type: "type" } as const;

/** The options of each dropdown action (undefined while loading). */
function options(
    entity: BulkEntity,
    d: { members?: ReturnType<typeof useCrmMembers>["data"]; settings?: ReturnType<typeof useCrmSettings>["data"]; pipelines?: ReturnType<typeof usePipelines>["data"] },
): Record<keyof typeof FIELD, MenuOption[] | undefined> {
    return {
        assign: d.members?.map((m) => ({ id: m.id, label: memberLabel(m) })),
        set_status: d.settings?.lead_statuses.filter((s) => !s.is_converted && !s.archived_at).map((s) => ({ id: s.id, label: s.name, lost: s.is_lost })),
        set_lifecycle: d.settings?.lifecycle_stages.filter((s) => !s.archived_at).map((s) => ({ id: s.id, label: s.name })),
        set_type: entity === "CRM_COMPANY" ? CompanyTypeFormOptions.map((o) => ({ id: o.id, label: o.label })) : [],
        set_stage: d.pipelines?.flatMap((p) => p.stages.map((s) => ({ id: s.id, label: (d.pipelines?.length ?? 0) > 1 ? `${p.name} · ${s.name}` : s.name, lost: s.is_lost }))),
    };
}

/** Archive confirmation, or the loss reason for a lost lead status / deal stage picked in a dropdown. */
function BulkDialog({ entity, dialog, count, pending, onClose, onRun }: { entity: BulkEntity; dialog: BulkDialogState; count: number; pending: boolean; onClose: () => void; onRun: (dto: Omit<BulkActionDto, "entity_type" | "ids">, label: string) => void }) {
    const open = !!dialog;
    const action = dialog?.action;
    const settings = useCrmSettings(false, open && action !== "archive");
    const [reason, setReason] = useState("");
    useEffect(() => setReason(""), [dialog]);
    const lossReasons = settings.data?.loss_reasons.filter((l) => !l.archived_at && (l.applies_to === "BOTH" || l.applies_to === (entity === "CRM_LEAD" ? "LEAD" : "DEAL"))) ?? [];

    const submit = () => {
        if (!action || !dialog) return;
        if (action === "archive") return onRun({ action }, "Archive");
        if (!dialog.value || !reason || !(action in FIELD)) return;
        onRun({ action, [FIELD[action as keyof typeof FIELD]]: dialog.value, lost_reason_id: reason }, dialog.title);
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !o && !pending && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{action === "archive" ? dialog?.title : `${dialog?.title}: why were they lost?`}</DialogTitle>
                    <DialogDescription>{action === "archive" ? "Archived records leave lists and pickers. You can restore them later." : `Applies to ${count} selected record${count === 1 ? "" : "s"}. Records you can't change are skipped and listed.`}</DialogDescription>
                </DialogHeader>
                {action !== "archive" && (
                    <div className="space-y-1.5">
                        <Label>Reason lost</Label>
                        <Select value={reason} onValueChange={setReason}>
                            <SelectTrigger aria-label="Reason lost"><SelectValue placeholder={settings.data ? "Choose a reason" : "Loading…"} /></SelectTrigger>
                            <SelectContent>{lossReasons.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent>
                        </Select>
                        {action === "set_stage" && <p className="text-xs text-muted-foreground">Deals in another pipeline than the chosen stage are skipped.</p>}
                    </div>
                )}
                <DialogFooter>
                    <Button variant="ghost" onClick={onClose} disabled={pending}>Cancel</Button>
                    <Button onClick={submit} loading={pending} disabled={action !== "archive" && !reason} variant={action === "archive" ? "destructive" : "default"}>Apply</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
