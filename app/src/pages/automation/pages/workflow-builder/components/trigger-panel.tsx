import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { browserTimezoneOrUtc } from "@/lib/timezone";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { usePreviewSchedule } from "@/features/automation/hooks/use-automation";
import type { ConditionGroup, InboundWebhook, RuleDefinitionFields, TriggerEntry, TriggerKind } from "@/features/automation/interfaces/automation.interfaces";
import { ModuleKeyOptions, SchedulePresetOptions, TriggerKindFormOptions } from "@/config/constants/dropdowns/automation/automation.options";
import { ConditionsEditor } from "./conditions-editor";
import { DateTriggerEditor } from "./date-trigger-editor";

const NONE = "__none";

/** Record types that can show a "Run workflow" button (MANUAL trigger with `entity_type`). */
export const RecordButtonOptions = [
    { id: "CRM_DEAL", label: "Deals" },
    { id: "CRM_COMPANY", label: "Companies" },
    { id: "CRM_CONTACT", label: "Contacts" },
    { id: "CRM_LEAD", label: "Leads" },
    { id: "TICKET", label: "Support tickets" },
    { id: "PROJECT", label: "Projects" },
    { id: "TASK", label: "Tasks" },
];

interface Props {
    draft: RuleDefinitionFields;
    setDraft: (fn: (d: RuleDefinitionFields) => RuleDefinitionFields) => void;
    triggers: TriggerEntry[];
    inbound: InboundWebhook[];
}

/** Trigger node settings: what starts the workflow and the filter conditions on the event. */
export function TriggerPanel({ draft, setDraft, triggers, inbound }: Props) {
    const preview = usePreviewSchedule();
    const set = <K extends keyof RuleDefinitionFields>(key: K, value: RuleDefinitionFields[K]) => setDraft((d) => ({ ...d, [key]: value }));
    const trigger = triggers.find((t) => t.key === draft.trigger_key);
    const eventTriggers = triggers.filter((t) => t.kind === "EVENT");
    const dateTriggers = triggers.filter((t) => t.kind === "DATE_RELATIVE");
    const cron = draft.trigger_config?.cron ?? "";
    const preset = SchedulePresetOptions.some((o) => o.id === cron) ? cron : "custom";

    const setTriggerKind = (kind: TriggerKind) => {
        const key = kind === "MANUAL" ? "manual" : kind === "SCHEDULE" ? "schedule.cron" : "";
        const config = kind === "SCHEDULE" ? { cron: "0 9 * * 1-5", timezone: browserTimezoneOrUtc() } : kind === "DATE_RELATIVE" ? { offset_days: 3, direction: "before" as const } : null;
        setDraft((d) => ({ ...d, trigger_kind: kind, trigger_key: key, trigger_config: config }));
    };

    return (
        <div className="space-y-5">
            <div className="space-y-1.5">
                <Label>Starts when</Label>
                <Select value={draft.trigger_kind} onValueChange={(v) => setTriggerKind(v as TriggerKind)}>
                    <SelectTrigger aria-label="Trigger type"><SelectValue /></SelectTrigger>
                    <SelectContent>{TriggerKindFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </div>

            {draft.trigger_kind === "EVENT" && (
                <div className="space-y-1.5">
                    <Label>Event</Label>
                    <EventPicker value={draft.trigger_key} onChange={(key) => set("trigger_key", key)} options={eventTriggers} />
                    {trigger && (
                        <p className="text-xs text-muted-foreground">
                            {trigger.description}
                            {trigger.required_permission && !trigger.can_use && <span className="text-warning"> Needs {trigger.required_permission} (or a service account you manage).</span>}
                        </p>
                    )}
                </div>
            )}

            {draft.trigger_kind === "SCHEDULE" && (
                <div className="space-y-3">
                    <div className="space-y-1.5">
                        <Label>Repeat</Label>
                        <Select value={preset} onValueChange={(v) => set("trigger_config", { ...draft.trigger_config, cron: v === "custom" ? cron : v })}>
                            <SelectTrigger aria-label="Repeat"><SelectValue /></SelectTrigger>
                            <SelectContent>{SchedulePresetOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="wf-cron">Cron expression</Label>
                        <Input id="wf-cron" className="font-mono" value={cron} onChange={(e) => set("trigger_config", { ...draft.trigger_config, cron: e.target.value })} placeholder="0 9 * * 1-5" />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="wf-tz">Timezone</Label>
                        <TimezoneSelect id="wf-tz" value={draft.trigger_config?.timezone ?? "UTC"} onChange={(tz) => set("trigger_config", { ...draft.trigger_config, timezone: tz })} />
                    </div>
                    <Button type="button" variant="outline" size="sm" loading={preview.isPending} onClick={() => preview.mutate({ kind: "CRON", cron_expression: cron, timezone: draft.trigger_config?.timezone ?? "UTC" })}>Preview next runs</Button>
                    {preview.data && <ul className="space-y-0.5 text-xs text-muted-foreground">{preview.data.next_runs.map((d) => <li key={d}>{formatDateTime(d)}</li>)}</ul>}
                </div>
            )}

            {draft.trigger_kind === "DATE_RELATIVE" && (
                <DateTriggerEditor triggerKey={draft.trigger_key} config={draft.trigger_config} options={dateTriggers} onChange={(key, config) => setDraft((d) => ({ ...d, trigger_key: key, trigger_config: config }))} />
            )}

            {draft.trigger_kind === "MANUAL" && (
                <div className="space-y-1.5">
                    <Label>Run workflow button on</Label>
                    <Select value={(draft.trigger_config?.entity_type as string | undefined) ?? NONE} onValueChange={(v) => set("trigger_config", v === NONE ? null : { entity_type: v })}>
                        <SelectTrigger aria-label="Run workflow button on"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value={NONE}>No button — Run now, API and MCP only</SelectItem>
                            {RecordButtonOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                        {draft.trigger_config?.entity_type
                            ? "Once published and enabled, record pages show “Run workflow” for people with automation.rules.run. The record id is {{event.entity_id}}."
                            : "Runs when someone with automation.rules.run presses “Run now”, or through the API / MCP."}
                    </p>
                </div>
            )}

            {draft.trigger_kind === "INBOUND_WEBHOOK" && (
                <div className="space-y-1.5">
                    <Label>Inbound endpoint</Label>
                    <Select value={draft.trigger_key || NONE} onValueChange={(v) => set("trigger_key", v === NONE ? "" : v)}>
                        <SelectTrigger aria-label="Inbound endpoint"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value={NONE}>Choose an endpoint</SelectItem>
                            {inbound.filter((h) => h.status !== "REVOKED").map((h) => <SelectItem key={h.id} value={h.event_key}>{h.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    {!inbound.length && <p className="text-xs text-muted-foreground">Create an inbound endpoint under Webhooks first.</p>}
                </div>
            )}

            <div className="space-y-1.5 border-t border-border pt-4">
                <Label>Only continue when</Label>
                <p className="text-xs text-muted-foreground">Optional filter on the event. Use an If block for branches later in the flow.</p>
                <ConditionsEditor value={draft.conditions as ConditionGroup} onChange={(c) => set("conditions", c)} fields={trigger?.fields} />
            </div>
        </div>
    );
}

export function EventPicker({ value, onChange, options }: { value: string; onChange: (key: string) => void; options: { key: string; name: string; module: string; can_use: boolean; source: string }[] }) {
    const [open, setOpen] = useState(false);
    const selected = options.find((o) => o.key === value);
    const groups = useMemo(() => {
        const map = new Map<string, typeof options>();
        options.forEach((o) => map.set(o.module, [...(map.get(o.module) ?? []), o]));
        return [...map.entries()];
    }, [options]);
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button type="button" variant="outline" role="combobox" aria-expanded={open} aria-label="Event" className="w-full justify-between font-normal">
                    <span className={cn("truncate", !value && "text-muted-foreground")}>{selected ? selected.name : value || "Choose an event"}</span>
                    <ChevronsUpDown className="opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0" align="start">
                <Command>
                    <CommandInput placeholder="Search events…" />
                    <CommandList>
                        <CommandEmpty>No event found</CommandEmpty>
                        {groups.map(([module, items]) => (
                            <CommandGroup key={module} heading={getDropdownOptionLabel(ModuleKeyOptions, module)}>
                                {items.map((o) => (
                                    <CommandItem key={o.key} value={`${o.name} ${o.key}`} onSelect={() => { onChange(o.key); setOpen(false); }}>
                                        <Check className={cn("size-4", value === o.key ? "opacity-100" : "opacity-0")} />
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-[13px]">{o.name}</div>
                                            <div className="truncate font-mono text-xs text-muted-foreground">{o.key}</div>
                                        </div>
                                        {o.source === "discovered" && <Badge variant="info">seen</Badge>}
                                        {!o.can_use && <Badge variant="neutral">no access</Badge>}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        ))}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}
