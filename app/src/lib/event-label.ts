import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import { humanizeEventKey } from "@/lib/humanize";

/**
 * The one way to show an event / audit / history type to people (timelines, activity feeds, audit logs, webhook and
 * notification logs). Looks the key up in the module's label catalog (`config/constants/dropdowns/**`, e.g.
 * `ContractHistoryEventOptions`) and falls back to a readable form of the key: "contract.ai_finding_accepted" →
 * "Contract AI finding accepted". Never render a raw `module.resource.action` key as the main text.
 */
export function eventLabel(key: string | null | undefined, ...catalogs: readonly (readonly DropdownOption<string>[])[]): string {
    if (!key) return "";
    for (const options of catalogs) {
        const hit = options.find((o) => o.id === key);
        if (hit) return hit.label;
    }
    return humanizeEventKey(key);
}
