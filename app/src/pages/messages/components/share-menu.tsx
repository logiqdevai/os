import { Share2 } from "lucide-react";
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from "@/components/ui/dropdown-menu";
import type { ShareableRecordType } from "@/features/messaging/interfaces/messaging.interfaces";
import { SHARE_GROUPS, SHARE_TYPES } from "./record-share-types";

/**
 * The composer's "Share" submenu (12 §24): readable record types grouped by area (Work · CRM · Support · Finance · Docs).
 * Picking one opens the share picker on that type.
 * @perm each item needs its type's read permission (types come from useShareableTypes)
 */
export function ShareMenu({ types, disabled, onPick }: { types: ShareableRecordType[]; disabled?: boolean; onPick: (t: ShareableRecordType) => void }) {
    const groups = SHARE_GROUPS.map((g) => ({ group: g, items: types.filter((t) => SHARE_TYPES[t].group === g) })).filter((g) => g.items.length);
    return (
        <DropdownMenuSub>
            <DropdownMenuSubTrigger disabled={disabled} className="gap-2.5 px-2.5 py-2">
                <Share2 className="size-4 text-muted-foreground" /> Share a record
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-[70vh] w-56 overflow-y-auto p-1.5">
                {groups.map(({ group, items }, i) => (
                    <div key={group}>
                        {i > 0 && <DropdownMenuSeparator />}
                        <DropdownMenuLabel className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{group}</DropdownMenuLabel>
                        {items.map((t) => {
                            const Icon = SHARE_TYPES[t].icon;
                            return <DropdownMenuItem key={t} className="gap-2.5 px-2.5 py-1.5" onSelect={() => onPick(t)}><Icon /> {SHARE_TYPES[t].label}</DropdownMenuItem>;
                        })}
                    </div>
                ))}
            </DropdownMenuSubContent>
        </DropdownMenuSub>
    );
}
