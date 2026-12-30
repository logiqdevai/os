import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { useAutosave } from "@/hooks/use-autosave";
import { SaveStatus } from "@/components/ui/save-status";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useTrashSettings, useUpdateAppTrashSettings, useUpdateTrashDefault } from "@/features/trash/hooks/use-trash";
import type { AppTrashSettings, TrashModule } from "@/features/trash/interfaces/trash.interfaces";
import { getTrashRetentionLabel, trashRetentionOptions, TRASH_RETENTION_INHERIT } from "@/config/constants/dropdowns/shared/trash-retention.options";

const toValue = (days: number | null) => (days === null ? "never" : String(days));
const toDays = (value: string) => (value === "never" ? null : Number(value));

/**
 * "Keep trashed items for" — one app's trash period (its Settings page and the Trash page's settings dialog).
 * Follows the organization default unless the app sets its own. Saved as soon as a value is picked.
 * @perm save <app>.trash.manage (read-only otherwise)
 * @api GET /trash/settings · PUT /trash/settings/:module
 */
export function TrashRetentionCard({ module, bare = false }: { module: TrashModule; bare?: boolean }) {
    const settings = useTrashSettings();
    const app = settings.data?.apps.find((a) => a.module === module);
    if (settings.isPending) return <Skeleton className="h-20 w-full rounded-lg" />;
    if (!settings.data || !app) return null;
    return <AppRetentionRow app={app} defaultDays={settings.data.default_days} legalHold={settings.data.legal_hold} bare={bare} />;
}

function AppRetentionRow({ app, defaultDays, legalHold, bare }: { app: AppTrashSettings; defaultDays: number | null; legalHold: boolean; bare: boolean }) {
    const update = useUpdateAppTrashSettings();
    const stored = app.inherit ? TRASH_RETENTION_INHERIT : toValue(app.retention_days);
    const [value, setValue] = useState(stored);
    useEffect(() => setValue(stored), [stored]);
    const autosave = useAutosave({
        value,
        enabled: app.can_manage,
        delay: 200,
        save: (v) => update.mutateAsync(v === TRASH_RETENTION_INHERIT ? { module: app.module, inherit: true } : { module: app.module, inherit: false, retention_days: toDays(v) }),
    });
    const options = trashRetentionOptions(app.inherit ? null : app.retention_days);

    return (
        <div className={bare ? "space-y-3" : "space-y-3 rounded-lg border border-border bg-card p-4"}>
            <div className="flex items-start gap-3">
                <Trash2 className="mt-0.5 size-4 flex-none text-muted-foreground" />
                <div className="min-w-0">
                    <div className="text-[13px] font-medium text-foreground">Keep trashed items for</div>
                    <p className="text-xs text-muted-foreground">
                        Deleted {app.label} items stay in the trash and can be restored. After this period they are deleted permanently by the daily clean-up.
                        {legalHold && " A legal hold is on, so nothing is deleted permanently right now."}
                    </p>
                </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Select value={value} onValueChange={setValue} disabled={!app.can_manage}>
                    <SelectTrigger className="sm:w-64" aria-label={`Keep trashed ${app.label} items for`}><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value={TRASH_RETENTION_INHERIT}>Organization default ({getTrashRetentionLabel(defaultDays)})</SelectItem>
                        {options.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                    </SelectContent>
                </Select>
                <SaveStatus state={autosave} className="sm:ml-auto" />
            </div>
            {!app.can_manage && <p className="text-xs text-muted-foreground">Only people who manage the {app.label} trash can change this.</p>}
        </div>
    );
}

/**
 * Admin → Data retention: the organization default every app follows unless it sets its own, and each app's
 * current period.
 * @perm save organizations.retention.manage
 * @api GET /trash/settings · PUT /trash/settings
 */
export function TrashDefaultRetention() {
    const settings = useTrashSettings();
    const update = useUpdateTrashDefault();
    const stored = settings.data ? toValue(settings.data.default_days) : "30";
    const [value, setValue] = useState(stored);
    useEffect(() => setValue(stored), [stored]);
    const autosave = useAutosave({
        value,
        enabled: !!settings.data?.can_manage_default,
        delay: 200,
        save: (v) => update.mutateAsync(toDays(v)),
    });
    if (settings.isPending) return <Skeleton className="h-32 w-full rounded-lg" />;
    if (!settings.data) return null;
    const s = settings.data;
    return (
        <div className="divide-y divide-border-soft rounded-lg border border-border bg-card">
            <div className="space-y-3 px-4 py-3">
                <div>
                    <div className="text-[13px] font-medium text-foreground">Default for every app</div>
                    <p className="text-xs text-muted-foreground">How long deleted items stay in each app's trash before they are deleted permanently. Apps can set their own period in their settings.</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Select value={value} onValueChange={setValue} disabled={!s.can_manage_default}>
                        <SelectTrigger className="sm:w-56" aria-label="Default trash period"><SelectValue /></SelectTrigger>
                        <SelectContent>{trashRetentionOptions(s.default_days).map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                    <SaveStatus state={autosave} className="sm:ml-auto" />
                </div>
            </div>
            {s.apps.map((a) => (
                <div key={a.module} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                    <span className="text-foreground">{a.label}</span>
                    <span className="text-xs text-muted-foreground">{a.inherit ? `Default · ${getTrashRetentionLabel(a.effective_days)}` : `Own setting · ${getTrashRetentionLabel(a.effective_days)}`}</span>
                </div>
            ))}
        </div>
    );
}
