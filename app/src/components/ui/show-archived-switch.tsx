import { Switch } from "@/components/ui/switch";

/** "Show archived" toggle used by the status and type lists. */
export function ShowArchivedSwitch({ checked, onCheckedChange }: { checked: boolean; onCheckedChange: (v: boolean) => void }) {
    return <label className="flex items-center gap-2 text-[13px] text-muted-foreground"><Switch checked={checked} onCheckedChange={onCheckedChange} /> Show archived</label>;
}
