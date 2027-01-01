import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EntityPicker } from "@/components/ui/entity-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { usePermissions } from "@/hooks/use-permission";
import { useSessionData } from "@/features/session/hooks/use-session";
import { useServiceAccounts } from "@/features/admin/service-accounts/hooks/use-service-accounts";
import { useScopeOptions } from "@/features/automation/hooks/use-automation";
import type { RuleDefinitionFields, RuleScopeType } from "@/features/automation/interfaces/automation.interfaces";
import { ModuleKeyOptions, RuleScopeFormOptions } from "@/config/constants/dropdowns/automation/automation.options";
import { MemberPicker } from "@/components/automation/automation-ui";

const NONE = "__none";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    draft: RuleDefinitionFields;
    set: <K extends keyof RuleDefinitionFields>(key: K, value: RuleDefinitionFields[K]) => void;
}

/** Workflow settings: description, module, scope, owner, run-as, retries, rate limit, destructive steps. */
export function SettingsSheet({ open, onOpenChange, draft, set }: Props) {
    const p = usePermissions();
    const session = useSessionData();
    const serviceAccounts = useServiceAccounts({ limit: 200 }, open && p.can("automation.service_accounts.manage"));
    const [projectSearch, setProjectSearch] = useState("");
    const scopeOptions = useScopeOptions(useDebouncedValue(projectSearch), open && (draft.scope_type === "TEAM" || draft.scope_type === "PROJECT"));
    const [knownProject, setKnownProject] = useState<{ id: string; label: string } | null>(null);
    const projectItems = useMemo(() => {
        const items = (scopeOptions.data?.projects ?? []).map((x) => ({ id: x.id, label: x.code ? `${x.code} · ${x.name}` : x.name }));
        return knownProject && !items.some((i) => i.id === knownProject.id) ? [knownProject, ...items] : items;
    }, [scopeOptions.data, knownProject]);
    useEffect(() => {
        const hit = projectItems.find((i) => i.id === draft.project_id);
        if (hit && hit.id !== knownProject?.id) setKnownProject(hit);
    }, [projectItems, draft.project_id, knownProject]);

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-md">
                <SheetHeader>
                    <SheetTitle>Workflow settings</SheetTitle>
                    <SheetDescription>Saved with the draft like everything else.</SheetDescription>
                </SheetHeader>
                <div className="grid gap-4 px-4 pb-6">
                    <div className="space-y-1.5">
                        <Label htmlFor="wf-desc">Description</Label>
                        <Textarea id="wf-desc" rows={2} value={draft.description ?? ""} onChange={(e) => set("description", e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label>Module</Label>
                        <Select value={draft.module ?? NONE} onValueChange={(v) => set("module", v === NONE ? null : v)}>
                            <SelectTrigger aria-label="Module"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NONE}>Not set</SelectItem>
                                {ModuleKeyOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5">
                        <Label>Scope</Label>
                        <Select value={draft.scope_type ?? "ORGANIZATION"} onValueChange={(v) => set("scope_type", v as RuleScopeType)}>
                            <SelectTrigger aria-label="Scope"><SelectValue /></SelectTrigger>
                            <SelectContent>{RuleScopeFormOptions.filter((o) => o.id !== "PROJECT_TYPE").map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    {draft.scope_type === "BRANCH" && (
                        <div className="space-y-1.5">
                            <Label>Branch</Label>
                            <Select value={draft.branch_id ?? NONE} onValueChange={(v) => set("branch_id", v === NONE ? null : v)}>
                                <SelectTrigger aria-label="Branch"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={NONE}>Choose a branch</SelectItem>
                                    {session?.branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    {draft.scope_type === "TEAM" && (
                        <div className="space-y-1.5">
                            <Label>Team</Label>
                            <EntityPicker items={(scopeOptions.data?.teams ?? []).map((t) => ({ id: t.id, label: t.name }))} value={draft.team_id} onChange={(v) => set("team_id", v)} placeholder="Choose a team" loading={scopeOptions.isPending} ariaLabel="Team" className="h-9" />
                        </div>
                    )}
                    {draft.scope_type === "PROJECT" && (
                        <div className="space-y-1.5">
                            <Label>Project</Label>
                            <EntityPicker items={projectItems} value={draft.project_id} onChange={(v) => set("project_id", v)} onSearch={setProjectSearch} placeholder="Choose a project" emptyText="No project found (needs projects.projects.read)" loading={scopeOptions.isFetching} ariaLabel="Project" className="h-9" />
                        </div>
                    )}
                    {draft.scope_type && draft.scope_type !== "ORGANIZATION" && (
                        <p className="-mt-2 text-xs text-muted-foreground">The workflow only runs for events that carry the matching id. Members scoped to it can see and edit the workflow.</p>
                    )}
                    <div className="space-y-1.5">
                        <Label>Owner</Label>
                        <MemberPicker value={draft.owner_membership_id ? [draft.owner_membership_id] : []} onChange={(ids) => set("owner_membership_id", ids[0] ?? null)} placeholder="You (default)" />
                        <p className="text-xs text-muted-foreground">Blocks run with the owner's permissions unless a service account is set.</p>
                    </div>
                    {p.can("automation.service_accounts.manage") && (
                        <div className="space-y-1.5">
                            <Label>Run as service account</Label>
                            <Select value={draft.run_as_service_account_id ?? NONE} onValueChange={(v) => set("run_as_service_account_id", v === NONE ? null : v)}>
                                <SelectTrigger aria-label="Run as service account"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={NONE}>No — run as the owner</SelectItem>
                                    {(serviceAccounts.data?.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="wf-retries">Retries on failure</Label>
                            <Input id="wf-retries" type="number" min={0} max={20} placeholder="Default" value={draft.max_retries ?? ""} onChange={(e) => set("max_retries", e.target.value === "" ? null : Number(e.target.value))} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="wf-rate">Max runs per hour</Label>
                            <Input id="wf-rate" type="number" min={1} placeholder="Default" value={draft.rate_limit_per_hour ?? ""} onChange={(e) => set("rate_limit_per_hour", e.target.value === "" ? null : Number(e.target.value))} />
                        </div>
                    </div>
                    <ToggleRow label="One run at a time per record" hint="Runs for the same record wait for each other." checked={!!draft.serialize_per_record} onChange={(v) => set("serialize_per_record", v)} />
                    <ToggleRow
                        label="Allow destructive and customer-facing blocks"
                        hint={p.can("automation.actions.destructive.enable") ? "Also needs destructive actions enabled in Automation settings." : "Needs automation.actions.destructive.enable."}
                        checked={!!draft.allow_destructive_actions}
                        disabled={!p.can("automation.actions.destructive.enable") && !draft.allow_destructive_actions}
                        onChange={(v) => set("allow_destructive_actions", v)}
                    />
                    {draft.allow_destructive_actions && (
                        <ToggleRow label="Ask the owner to approve each destructive block" checked={draft.require_approval_for_destructive !== false} onChange={(v) => set("require_approval_for_destructive", v)} />
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
}

function ToggleRow({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
    return (
        <div className="flex items-start justify-between gap-4">
            <div>
                <div className="text-[13px] text-foreground">{label}</div>
                {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
            </div>
            <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} />
        </div>
    );
}
