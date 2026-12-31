import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react";
import type { OrganizationCopyJob } from "@/features/admin/organizations/interfaces/organizations.interfaces";
import { CopyStatusOptions } from "@/config/constants/dropdowns/admin/organization-copy.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";

/**
 * Progress and summary of a copy into a new organization (01 §149): what was copied per category, or why it failed.
 * Used by the create dialog and the Organizations page.
 */
export function OrganizationCopyProgress({ copy }: { copy: OrganizationCopyJob }) {
    const running = copy.status === "QUEUED" || copy.status === "RUNNING";
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm">
                {running && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                {copy.status === "COMPLETED" && <CheckCircle2 className="size-4 text-success" />}
                {copy.status === "FAILED" && <CircleAlert className="size-4 text-danger" />}
                <span className="font-medium text-foreground">{getDropdownOptionLabel(CopyStatusOptions, copy.status)}</span>
                <span className="text-muted-foreground">from {copy.source_organization_name}</span>
            </div>
            {running && <p className="text-xs text-muted-foreground">This can take a minute for a large organization. You can close this window; the result stays on the Organizations page.</p>}
            {copy.status === "FAILED" && copy.error && <p className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger">{copy.error}</p>}
            {copy.result && copy.result.length > 0 && (
                <ul className="divide-y divide-border rounded-md border border-border">
                    {copy.result.map((c) => (
                        <li key={c.category} className="px-3 py-2">
                            <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="font-medium text-foreground">{c.label}</span>
                                <span className="tabular text-xs text-muted-foreground">{c.records ? `${c.records} copied` : "Nothing to copy"}</span>
                            </div>
                            {c.items.length > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{c.items.map((i) => `${i.count} ${(i.count === 1 ? singular(i.label) : i.label).toLowerCase()}`).join(" · ")}</p>}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** "Spaces" → "Space", "Statuses" → "Status", "Categories" → "Category": item labels are plural. */
function singular(label: string): string {
    const note = label.match(/^(.*?)( \(.*\))$/);
    if (note) return singular(note[1]) + note[2];
    if (/ies$/.test(label)) return label.replace(/ies$/, "y");
    if (/(ch|sh|ss|x|us)es$/.test(label)) return label.replace(/es$/, "");
    if (/[^s]s$/.test(label)) return label.replace(/s$/, "");
    return label;
}
