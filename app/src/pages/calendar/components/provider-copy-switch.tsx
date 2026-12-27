import { Switch } from "@/components/ui/switch";

/**
 * In the cancel / delete dialogs of an event synced to Google Calendar or Microsoft 365: also remove the copy there
 * (default) or keep it, no longer synced. Hidden when the event has no synced copy.
 * @api DELETE /calendar/events/:id?remove_from_provider= · POST /calendar/events/:id/cancel {remove_from_provider}
 */
export function ProviderCopySwitch({ providers, checked, onCheckedChange, disabled, hint }: { providers?: { label: string }[]; checked: boolean; onCheckedChange: (v: boolean) => void; disabled?: boolean; hint?: string }) {
    if (!providers?.length) return null;
    const names = providers.map((p) => p.label).join(" and ");
    return (
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5">
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">Also remove from {names}</span>
                <span className="block text-xs text-muted-foreground">{hint ?? "Turn off to keep the copy there. It will no longer sync with the app."}</span>
            </span>
            <Switch checked={checked} disabled={disabled} onCheckedChange={onCheckedChange} aria-label={`Also remove from ${names}`} />
        </label>
    );
}
